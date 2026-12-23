import {
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

/**
 * Five-minute rollups of upstream BDSMLR API latency.
 *
 * Histogram columns correspond to `HISTOGRAM_BOUNDS_MS` in
 * `src/server/upstreamMetrics.ts`, with `over_10000_ms` as the open-ended bin.
 */
export const upstreamLatencyBuckets = sqliteTable(
  "upstream_latency_buckets",
  {
    bucketStart: integer("bucket_start").notNull(),
    endpoint: text("endpoint").notNull(),
    outcome: text("outcome").notNull(),
    count: integer("count").notNull().default(0),
    durationSumMs: integer("duration_sum_ms").notNull().default(0),
    durationMaxMs: integer("duration_max_ms").notNull().default(0),
    queueSumMs: integer("queue_sum_ms").notNull().default(0),
    queueMaxMs: integer("queue_max_ms").notNull().default(0),
    le50Ms: integer("le_50_ms").notNull().default(0),
    le100Ms: integer("le_100_ms").notNull().default(0),
    le250Ms: integer("le_250_ms").notNull().default(0),
    le500Ms: integer("le_500_ms").notNull().default(0),
    le1000Ms: integer("le_1000_ms").notNull().default(0),
    le2500Ms: integer("le_2500_ms").notNull().default(0),
    le5000Ms: integer("le_5000_ms").notNull().default(0),
    le10000Ms: integer("le_10000_ms").notNull().default(0),
    over10000Ms: integer("over_10000_ms").notNull().default(0),
  },
  (table) => [
    primaryKey({
      columns: [table.bucketStart, table.endpoint, table.outcome],
    }),
  ],
);

export type UpstreamLatencyBucket =
  typeof upstreamLatencyBuckets.$inferSelect;
