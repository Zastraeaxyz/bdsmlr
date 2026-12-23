/**
 * SQLite storage for upstream latency rollups.
 *
 * Rows are written in batches from the in-memory accumulator and merged with
 * existing bucket rows using additive upserts. Queries aggregate stored
 * five-minute rows into the requested bucket width.
 */

import { and, eq, gte, lt, lte, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { resolve } from "node:path";
import { db } from "../db/sqlite";
import { upstreamLatencyBuckets } from "../db/schema";
import {
  HISTOGRAM_BOUNDS_MS,
  METRICS_BUCKET_SECONDS,
  upstreamMetrics,
  emptyHistogram,
  type LatencyRow,
  type LatencyOutcome,
} from "./upstreamMetrics";

const DEFAULT_RETENTION_DAYS = 30;
const MAX_RETENTION_DAYS = 365;
const UPSERT_CHUNK_SIZE = 40;

let ready: Promise<void> | null = null;
let flushing = false;

export function retentionDays(): number {
  const parsed = Number(process.env.METRICS_RETENTION_DAYS);
  if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_RETENTION_DAYS;
  return Math.min(Math.floor(parsed), MAX_RETENTION_DAYS);
}

/** Runs pending migrations once before the store is used. */
export function ensureMetricsStore(): Promise<void> {
  if (!ready) {
    const migrationsFolder = resolve(process.cwd(), "src/db/migrations");
    ready = migrate(db, { migrationsFolder }).then(
      () => undefined,
      (error) => {
        ready = null;
        throw error;
      },
    );
  }
  return ready;
}

function toInsertValues(row: LatencyRow) {
  const [le50, le100, le250, le500, le1000, le2500, le5000, le10000, over] =
    row.histogram;
  return {
    bucketStart: row.bucketStart,
    endpoint: row.endpoint,
    outcome: row.outcome,
    count: row.count,
    durationSumMs: row.durationSumMs,
    durationMaxMs: row.durationMaxMs,
    queueSumMs: row.queueSumMs,
    queueMaxMs: row.queueMaxMs,
    le50Ms: le50 ?? 0,
    le100Ms: le100 ?? 0,
    le250Ms: le250 ?? 0,
    le500Ms: le500 ?? 0,
    le1000Ms: le1000 ?? 0,
    le2500Ms: le2500 ?? 0,
    le5000Ms: le5000 ?? 0,
    le10000Ms: le10000 ?? 0,
    over10000Ms: over ?? 0,
  };
}

async function upsertRows(rows: LatencyRow[]): Promise<void> {
  const table = upstreamLatencyBuckets;
  for (let offset = 0; offset < rows.length; offset += UPSERT_CHUNK_SIZE) {
    const chunk = rows.slice(offset, offset + UPSERT_CHUNK_SIZE);
    await db
      .insert(table)
      .values(chunk.map(toInsertValues))
      .onConflictDoUpdate({
        target: [table.bucketStart, table.endpoint, table.outcome],
        set: {
          count: sql`${table.count} + excluded.count`,
          durationSumMs: sql`${table.durationSumMs} + excluded.duration_sum_ms`,
          durationMaxMs: sql`max(${table.durationMaxMs}, excluded.duration_max_ms)`,
          queueSumMs: sql`${table.queueSumMs} + excluded.queue_sum_ms`,
          queueMaxMs: sql`max(${table.queueMaxMs}, excluded.queue_max_ms)`,
          le50Ms: sql`${table.le50Ms} + excluded.le_50_ms`,
          le100Ms: sql`${table.le100Ms} + excluded.le_100_ms`,
          le250Ms: sql`${table.le250Ms} + excluded.le_250_ms`,
          le500Ms: sql`${table.le500Ms} + excluded.le_500_ms`,
          le1000Ms: sql`${table.le1000Ms} + excluded.le_1000_ms`,
          le2500Ms: sql`${table.le2500Ms} + excluded.le_2500_ms`,
          le5000Ms: sql`${table.le5000Ms} + excluded.le_5000_ms`,
          le10000Ms: sql`${table.le10000Ms} + excluded.le_10000_ms`,
          over10000Ms: sql`${table.over10000Ms} + excluded.over_10000_ms`,
        },
      });
  }
}

/**
 * Drains pending samples into SQLite. Returns the number of bucket rows
 * written. Pending rows are merged back if the write fails.
 */
export async function flushUpstreamMetrics(): Promise<number> {
  if (flushing) return 0;
  flushing = true;
  try {
    await ensureMetricsStore();
    const rows = upstreamMetrics.drain();
    if (rows.length === 0) return 0;
    try {
      await upsertRows(rows);
      return rows.length;
    } catch (error) {
      upstreamMetrics.merge(rows);
      throw error;
    }
  } finally {
    flushing = false;
  }
}

export async function pruneUpstreamMetrics(
  days = retentionDays(),
  nowMs = Date.now(),
): Promise<void> {
  await ensureMetricsStore();
  const cutoff = Math.floor(nowMs / 1000) - days * 86_400;
  await db
    .delete(upstreamLatencyBuckets)
    .where(lt(upstreamLatencyBuckets.bucketStart, cutoff));
}

export interface LatencyQuery {
  fromSec: number;
  toSec: number;
  bucketSeconds: number;
  endpoint?: string;
  outcome?: LatencyOutcome;
}

function parseOutcome(value: string): LatencyOutcome {
  return value as LatencyOutcome;
}

function rowFromRecord(record: {
  bucketStart: number;
  endpoint: string;
  outcome: string;
  count: number;
  durationSumMs: number;
  durationMaxMs: number;
  queueSumMs: number;
  queueMaxMs: number;
  le50Ms: number;
  le100Ms: number;
  le250Ms: number;
  le500Ms: number;
  le1000Ms: number;
  le2500Ms: number;
  le5000Ms: number;
  le10000Ms: number;
  over10000Ms: number;
}): LatencyRow {
  const histogram = emptyHistogram();
  histogram[0] = record.le50Ms;
  histogram[1] = record.le100Ms;
  histogram[2] = record.le250Ms;
  histogram[3] = record.le500Ms;
  histogram[4] = record.le1000Ms;
  histogram[5] = record.le2500Ms;
  histogram[6] = record.le5000Ms;
  histogram[7] = record.le10000Ms;
  histogram[8] = record.over10000Ms;
  return {
    bucketStart: record.bucketStart,
    endpoint: record.endpoint,
    outcome: parseOutcome(record.outcome),
    count: record.count,
    durationSumMs: record.durationSumMs,
    durationMaxMs: record.durationMaxMs,
    queueSumMs: record.queueSumMs,
    queueMaxMs: record.queueMaxMs,
    histogram,
  };
}

/** Reads latency rollups, grouped by endpoint, outcome, and bucket width. */
export async function queryUpstreamLatency(
  query: LatencyQuery,
): Promise<LatencyRow[]> {
  await ensureMetricsStore();
  const table = upstreamLatencyBuckets;
  const width = Math.max(1, query.bucketSeconds);
  const bucketExpr = sql<number>`((${table.bucketStart} / ${width}) * ${width})`.mapWith(
    Number,
  );

  const filters = [
    gte(table.bucketStart, query.fromSec),
    lte(table.bucketStart, query.toSec),
  ];
  if (query.endpoint) filters.push(eq(table.endpoint, query.endpoint));
  if (query.outcome) filters.push(eq(table.outcome, query.outcome));

  const records = await db
    .select({
      bucketStart: bucketExpr,
      endpoint: table.endpoint,
      outcome: table.outcome,
      count: sql<number>`sum(${table.count})`.mapWith(Number),
      durationSumMs: sql<number>`sum(${table.durationSumMs})`.mapWith(Number),
      durationMaxMs: sql<number>`max(${table.durationMaxMs})`.mapWith(Number),
      queueSumMs: sql<number>`sum(${table.queueSumMs})`.mapWith(Number),
      queueMaxMs: sql<number>`max(${table.queueMaxMs})`.mapWith(Number),
      le50Ms: sql<number>`sum(${table.le50Ms})`.mapWith(Number),
      le100Ms: sql<number>`sum(${table.le100Ms})`.mapWith(Number),
      le250Ms: sql<number>`sum(${table.le250Ms})`.mapWith(Number),
      le500Ms: sql<number>`sum(${table.le500Ms})`.mapWith(Number),
      le1000Ms: sql<number>`sum(${table.le1000Ms})`.mapWith(Number),
      le2500Ms: sql<number>`sum(${table.le2500Ms})`.mapWith(Number),
      le5000Ms: sql<number>`sum(${table.le5000Ms})`.mapWith(Number),
      le10000Ms: sql<number>`sum(${table.le10000Ms})`.mapWith(Number),
      over10000Ms: sql<number>`sum(${table.over10000Ms})`.mapWith(Number),
    })
    .from(table)
    .where(and(...filters))
    .groupBy(bucketExpr, table.endpoint, table.outcome);

  return records.map(rowFromRecord).sort((left, right) => {
    if (left.bucketStart !== right.bucketStart) {
      return left.bucketStart - right.bucketStart;
    }
    if (left.endpoint !== right.endpoint) {
      return left.endpoint.localeCompare(right.endpoint);
    }
    return left.outcome.localeCompare(right.outcome);
  });
}

export { HISTOGRAM_BOUNDS_MS, METRICS_BUCKET_SECONDS };
