/**
 * In-memory rollups of BDSMLR API latency.
 *
 * Samples are collected in process and flushed to SQLite in 5-minute buckets.
 * Percentiles are estimated from fixed duration buckets instead of storing
 * every request, so long windows stay cheap to query.
 */

export const METRICS_BUCKET_SECONDS = 300;
export const HISTOGRAM_BOUNDS_MS = [
  50, 100, 250, 500, 1000, 2500, 5000, 10000,
] as const;
export const HISTOGRAM_BIN_COUNT = HISTOGRAM_BOUNDS_MS.length + 1;

export type LatencyOutcome =
  | "ok"
  | "client_error"
  | "server_error"
  | "rate_limited"
  | "unavailable"
  | "network";

export const UPSTREAM_OUTCOMES: LatencyOutcome[] = [
  "ok",
  "client_error",
  "server_error",
  "rate_limited",
  "unavailable",
  "network",
];

export interface UpstreamSample {
  endpoint: string;
  outcome: LatencyOutcome;
  /** Time from starting the fetch until the response body is read. */
  durationMs: number;
  /** Time the request waited for a concurrency slot. */
  queueMs: number;
}

export interface LatencyRow {
  bucketStart: number;
  endpoint: string;
  outcome: LatencyOutcome;
  count: number;
  durationSumMs: number;
  durationMaxMs: number;
  queueSumMs: number;
  queueMaxMs: number;
  histogram: number[];
}

export interface PercentileEstimates {
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
}

export function histogramBinIndex(durationMs: number): number {
  for (let index = 0; index < HISTOGRAM_BOUNDS_MS.length; index += 1) {
    if (durationMs <= HISTOGRAM_BOUNDS_MS[index]) return index;
  }
  return HISTOGRAM_BOUNDS_MS.length;
}

export function emptyHistogram(): number[] {
  return new Array<number>(HISTOGRAM_BIN_COUNT).fill(0);
}

export function bucketStartFor(
  timeMs: number,
  bucketSeconds = METRICS_BUCKET_SECONDS,
): number {
  const seconds = Math.floor(timeMs / 1000);
  return Math.floor(seconds / bucketSeconds) * bucketSeconds;
}

export function addRowTotals(target: LatencyRow, source: LatencyRow): void {
  target.count += source.count;
  target.durationSumMs += source.durationSumMs;
  target.durationMaxMs = Math.max(target.durationMaxMs, source.durationMaxMs);
  target.queueSumMs += source.queueSumMs;
  target.queueMaxMs = Math.max(target.queueMaxMs, source.queueMaxMs);
  for (let index = 0; index < target.histogram.length; index += 1) {
    target.histogram[index] += source.histogram[index] ?? 0;
  }
}

/**
 * Estimates a percentile by linear interpolation inside the histogram bin
 * that contains the rank. The last bin is open-ended and uses the observed
 * maximum as its upper edge.
 */
export function estimatePercentile(
  histogram: number[],
  percentile: number,
  maxMs: number,
): number {
  const total = histogram.reduce((sum, count) => sum + count, 0);
  if (total <= 0) return 0;

  const rank = (percentile / 100) * total;
  let cumulative = 0;
  let lowerBound = 0;

  for (let index = 0; index < HISTOGRAM_BOUNDS_MS.length; index += 1) {
    const binCount = histogram[index] ?? 0;
    if (binCount <= 0) {
      lowerBound = HISTOGRAM_BOUNDS_MS[index];
      continue;
    }
    const upperBound = HISTOGRAM_BOUNDS_MS[index];
    if (cumulative + binCount >= rank) {
      const fraction = (rank - cumulative) / binCount;
      const estimate = lowerBound + (upperBound - lowerBound) * fraction;
      return Math.round(Math.min(estimate, maxMs));
    }
    cumulative += binCount;
    lowerBound = upperBound;
  }

  const overflowCount = histogram[HISTOGRAM_BOUNDS_MS.length] ?? 0;
  if (overflowCount <= 0) return Math.round(maxMs);
  const upperBound = Math.max(maxMs, lowerBound);
  const fraction = (rank - cumulative) / overflowCount;
  return Math.round(lowerBound + (upperBound - lowerBound) * fraction);
}

export function estimatePercentiles(
  histogram: number[],
  maxMs: number,
): PercentileEstimates {
  return {
    p50Ms: estimatePercentile(histogram, 50, maxMs),
    p95Ms: estimatePercentile(histogram, 95, maxMs),
    p99Ms: estimatePercentile(histogram, 99, maxMs),
  };
}

export class UpstreamMetricsAccumulator {
  private rows = new Map<string, LatencyRow>();

  record(sample: UpstreamSample, nowMs = Date.now()): void {
    const bucketStart = bucketStartFor(nowMs);
    const key = `${bucketStart}\u0000${sample.endpoint}\u0000${sample.outcome}`;
    let row = this.rows.get(key);
    if (!row) {
      row = {
        bucketStart,
        endpoint: sample.endpoint,
        outcome: sample.outcome,
        count: 0,
        durationSumMs: 0,
        durationMaxMs: 0,
        queueSumMs: 0,
        queueMaxMs: 0,
        histogram: emptyHistogram(),
      };
      this.rows.set(key, row);
    }
    const durationMs = Math.max(0, Math.round(sample.durationMs));
    const queueMs = Math.max(0, Math.round(sample.queueMs));
    row.count += 1;
    row.durationSumMs += durationMs;
    row.durationMaxMs = Math.max(row.durationMaxMs, durationMs);
    row.queueSumMs += queueMs;
    row.queueMaxMs = Math.max(row.queueMaxMs, queueMs);
    row.histogram[histogramBinIndex(durationMs)] += 1;
  }

  /** Returns the pending rows and clears the accumulator. */
  drain(): LatencyRow[] {
    const rows = [...this.rows.values()];
    this.rows = new Map();
    return rows;
  }

  /** Adds previously drained rows back, typically after a failed flush. */
  merge(rows: LatencyRow[]): void {
    for (const row of rows) {
      const key = `${row.bucketStart}\u0000${row.endpoint}\u0000${row.outcome}`;
      const existing = this.rows.get(key);
      if (existing) {
        addRowTotals(existing, row);
      } else {
        this.rows.set(key, {
          ...row,
          histogram: [...row.histogram],
        });
      }
    }
  }

  get pendingCount(): number {
    return this.rows.size;
  }
}

// Nitro bundles server plugins into a separate chunk from route handlers, so a
// module-level singleton would exist twice in the same process. Keep one
// accumulator on globalThis so all bundles record into the same queue.
const globalMetrics = globalThis as typeof globalThis & {
  __upstreamMetrics?: UpstreamMetricsAccumulator;
};

export const upstreamMetrics =
  globalMetrics.__upstreamMetrics ??
  (globalMetrics.__upstreamMetrics = new UpstreamMetricsAccumulator());
