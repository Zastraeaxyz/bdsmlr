import type { APIEvent } from "@solidjs/start/server";
import { timingSafeEqual } from "node:crypto";
import {
  HISTOGRAM_BOUNDS_MS,
  UPSTREAM_OUTCOMES,
  addRowTotals,
  emptyHistogram,
  estimatePercentiles,
  type LatencyRow,
  type LatencyOutcome,
} from "~/server/upstreamMetrics";
import {
  queryUpstreamLatency,
  retentionDays,
} from "~/server/upstreamMetricsStore";

const BUCKET_CHOICES: Record<string, number> = {
  "5m": 300,
  "15m": 900,
  "1h": 3600,
  "1d": 86400,
};

const OUTCOME_DEFINITIONS: Record<LatencyOutcome, string> = {
  ok: "BDSMLR answered with a 2xx or 3xx status.",
  client_error: "BDSMLR answered with a 4xx status of its own.",
  server_error: "BDSMLR answered with a 5xx status of its own.",
  rate_limited:
    "Cloudflare rate limited or challenged the request (upstream 429, challenge, or HTML 403).",
  unavailable:
    "Cloudflare returned an error page or an unavailable BDSMLR edge response.",
  network: "The request could not reach BDSMLR or timed out.",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, status);
}

function authorized(request: Request): boolean {
  const token = process.env.METRICS_TOKEN;
  if (!token) return true;
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice("Bearer ".length));
  const expected = Buffer.from(token);
  return (
    given.length === expected.length && timingSafeEqual(given, expected)
  );
}

function parseTimestamp(value: string): number | null {
  const numeric = Number(value);
  if (Number.isFinite(numeric) && value.trim() !== "") {
    // Accept unix seconds or milliseconds.
    return numeric > 1e12 ? Math.floor(numeric / 1000) : Math.floor(numeric);
  }
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return null;
  return Math.floor(parsed / 1000);
}

function parseFrom(value: string, nowSec: number): number | null {
  const relative = /^(\d+)([mhd])$/.exec(value);
  if (relative) {
    const amount = Number(relative[1]);
    const unitSeconds =
      relative[2] === "m" ? 60 : relative[2] === "h" ? 3600 : 86400;
    return nowSec - amount * unitSeconds;
  }
  return parseTimestamp(value);
}

function bucketSecondsFor(
  requested: string | null,
  rangeSeconds: number,
): number | null {
  if (!requested || requested === "auto") {
    if (rangeSeconds <= 6 * 3600) return 300;
    if (rangeSeconds <= 48 * 3600) return 900;
    if (rangeSeconds <= 8 * 86400) return 3600;
    return 86400;
  }
  return BUCKET_CHOICES[requested] ?? null;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function histogramArray(histogram: number[]) {
  return HISTOGRAM_BOUNDS_MS.map((bound, index) => ({
    leMs: bound as number | null,
    count: histogram[index] ?? 0,
  })).concat([{ leMs: null, count: histogram[histogram.length - 1] ?? 0 }]);
}

function formatBucket(row: LatencyRow) {
  return {
    start: new Date(row.bucketStart * 1000).toISOString(),
    endpoint: row.endpoint,
    outcome: row.outcome,
    count: row.count,
    averageMs: roundOneDecimal(row.durationSumMs / row.count),
    maxMs: row.durationMaxMs,
    averageQueueMs: roundOneDecimal(row.queueSumMs / row.count),
    maxQueueMs: row.queueMaxMs,
    ...estimatePercentiles(row.histogram, row.durationMaxMs),
    histogram: histogramArray(row.histogram),
  };
}

function formatSummary(rows: LatencyRow[]) {
  const byEndpoint = new Map<
    string,
    LatencyRow & { countsByOutcome: Record<string, number> }
  >();
  for (const row of rows) {
    let summary = byEndpoint.get(row.endpoint);
    if (!summary) {
      summary = {
        bucketStart: 0,
        endpoint: row.endpoint,
        outcome: "ok",
        count: 0,
        durationSumMs: 0,
        durationMaxMs: 0,
        queueSumMs: 0,
        queueMaxMs: 0,
        histogram: emptyHistogram(),
        countsByOutcome: {},
      };
      byEndpoint.set(row.endpoint, summary);
    }
    addRowTotals(summary, row);
    summary.countsByOutcome[row.outcome] =
      (summary.countsByOutcome[row.outcome] ?? 0) + row.count;
  }

  return [...byEndpoint.values()]
    .map((summary) => {
      const counts = summary.countsByOutcome;
      return {
        endpoint: summary.endpoint,
        count: summary.count,
        failureCount:
          (counts.server_error ?? 0) +
          (counts.rate_limited ?? 0) +
          (counts.unavailable ?? 0) +
          (counts.network ?? 0),
        countsByOutcome: counts,
        averageMs: roundOneDecimal(summary.durationSumMs / summary.count),
        maxMs: summary.durationMaxMs,
        averageQueueMs: roundOneDecimal(summary.queueSumMs / summary.count),
        maxQueueMs: summary.queueMaxMs,
        ...estimatePercentiles(summary.histogram, summary.durationMaxMs),
      };
    })
    .sort((left, right) => right.count - left.count);
}

export async function GET(event: APIEvent) {
  if (!authorized(event.request)) {
    return errorResponse("Unauthorized", 401);
  }

  const url = new URL(event.request.url);
  const nowSec = Math.floor(Date.now() / 1000);
  const retention = retentionDays();
  const oldestSec = nowSec - retention * 86_400;

  const fromParam = url.searchParams.get("from") ?? "24h";
  const toParam = url.searchParams.get("to");
  const parsedFrom = parseFrom(fromParam, nowSec);
  if (parsedFrom === null) {
    return errorResponse(
      "Invalid 'from'. Use an ISO timestamp, unix time, or a relative value such as 1h, 24h, or 7d.",
    );
  }
  const parsedTo = toParam ? parseTimestamp(toParam) : nowSec;
  if (parsedTo === null) {
    return errorResponse("Invalid 'to'. Use an ISO timestamp or unix time.");
  }

  const fromSec = Math.max(parsedFrom, oldestSec);
  const toSec = parsedTo;
  if (fromSec >= toSec) {
    return errorResponse("'from' must be earlier than 'to'.");
  }

  const endpoint = url.searchParams.get("endpoint")?.trim() || undefined;
  if (endpoint && !endpoint.startsWith("/")) {
    return errorResponse("'endpoint' must be an API path starting with '/'.");
  }

  const outcomeParam = url.searchParams.get("outcome") || undefined;
  if (
    outcomeParam &&
    !UPSTREAM_OUTCOMES.includes(outcomeParam as LatencyOutcome)
  ) {
    return errorResponse(
      `Invalid 'outcome'. Use one of: ${UPSTREAM_OUTCOMES.join(", ")}.`,
    );
  }

  const rangeSeconds = toSec - fromSec;
  const bucketSeconds = bucketSecondsFor(
    url.searchParams.get("bucket"),
    rangeSeconds,
  );
  if (bucketSeconds === null) {
    return errorResponse(
      `Invalid 'bucket'. Use one of: auto, ${Object.keys(BUCKET_CHOICES).join(", ")}.`,
    );
  }

  try {
    // Stored buckets start on 5-minute boundaries. Align the lower edge down so
    // the bucket overlapping the requested start is included.
    const alignedFrom =
      Math.floor(fromSec / 300) * 300;
    const rows = await queryUpstreamLatency({
      fromSec: alignedFrom,
      toSec,
      bucketSeconds,
      endpoint,
      outcome: outcomeParam as LatencyOutcome | undefined,
    });

    return jsonResponse({
      generatedAt: new Date().toISOString(),
      window: {
        from: new Date(fromSec * 1000).toISOString(),
        to: new Date(toSec * 1000).toISOString(),
        bucketSeconds,
        retentionDays: retention,
        clamped: parsedFrom < oldestSec,
        filters: { endpoint: endpoint ?? null, outcome: outcomeParam ?? null },
      },
      definitions: {
        samples:
          "Each sample is one real upstream BDSMLR API call from the gateway. Cache hits, coalesced requests, and breaker rejections are not recorded.",
        durationMs:
          "Time from starting the fetch until the response body is read. Excludes time waiting for a concurrency slot (queueMs).",
        queueMs:
          "Time the request waited for a free gateway concurrency slot, which shows throttling from the global concurrency cap.",
        percentiles:
          "p50Ms, p95Ms, and p99Ms are estimates by linear interpolation within fixed histogram bins. The open-ended bin uses maxMs as its upper edge. maxMs is exact.",
        histogram:
          "Histogram counts are per bin, not cumulative. Each entry with leMs is a bin for durations up to and including leMs; the final entry with leMs null counts durations over 10000 ms.",
        failures:
          "failureCount includes server_error, rate_limited, unavailable, and network outcomes. client_error counts BDSMLR's own 4xx answers such as a missing private post.",
        outcomes: OUTCOME_DEFINITIONS,
      },
      summary: formatSummary(rows),
      buckets: rows.map(formatBucket),
    });
  } catch (error) {
    console.error("[metrics] query failed:", error);
    return errorResponse("Could not read upstream metrics.", 500);
  }
}
