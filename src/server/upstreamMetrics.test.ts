import { describe, expect, it } from "vitest";
import {
  HISTOGRAM_BIN_COUNT,
  UpstreamMetricsAccumulator,
  addRowTotals,
  bucketStartFor,
  emptyHistogram,
  estimatePercentile,
  estimatePercentiles,
  histogramBinIndex,
} from "./upstreamMetrics";

describe("bucketStartFor", () => {
  it("aligns timestamps to five minute boundaries", () => {
    expect(bucketStartFor(0)).toBe(0);
    expect(bucketStartFor(299_999)).toBe(0);
    expect(bucketStartFor(300_000)).toBe(300);
    expect(bucketStartFor(1_700_000_123_000)).toBe(1_700_000_100);
  });
});

describe("histogramBinIndex", () => {
  it("maps durations to the first bound that contains them", () => {
    expect(histogramBinIndex(0)).toBe(0);
    expect(histogramBinIndex(50)).toBe(0);
    expect(histogramBinIndex(51)).toBe(1);
    expect(histogramBinIndex(10000)).toBe(7);
    expect(histogramBinIndex(10001)).toBe(8);
  });
});

describe("UpstreamMetricsAccumulator", () => {
  it("groups samples by bucket, endpoint, and outcome", () => {
    const accumulator = new UpstreamMetricsAccumulator();
    accumulator.record(
      { endpoint: "/v2/api/get-blog", outcome: "ok", durationMs: 120, queueMs: 2 },
      301_000,
    );
    accumulator.record(
      { endpoint: "/v2/api/get-blog", outcome: "ok", durationMs: 60, queueMs: 8 },
      302_000,
    );
    accumulator.record(
      { endpoint: "/v2/api/get-blog", outcome: "ok", durationMs: 900, queueMs: 0 },
      601_000,
    );
    accumulator.record(
      { endpoint: "/v2/api/get-blog", outcome: "rate_limited", durationMs: 30, queueMs: 0 },
      301_000,
    );

    expect(accumulator.pendingCount).toBe(3);
    const rows = accumulator.drain();
    expect(accumulator.pendingCount).toBe(0);

    const first = rows.find(
      (row) =>
        row.bucketStart === 300 &&
        row.endpoint === "/v2/api/get-blog" &&
        row.outcome === "ok",
    );
    expect(first).toMatchObject({
      count: 2,
      durationSumMs: 180,
      durationMaxMs: 120,
      queueSumMs: 10,
      queueMaxMs: 8,
    });
    expect(first?.histogram[1]).toBe(1);
    expect(first?.histogram[2]).toBe(1);

    const limited = rows.find((row) => row.outcome === "rate_limited");
    expect(limited?.count).toBe(1);
  });

  it("keeps overflow durations in the last bin", () => {
    const accumulator = new UpstreamMetricsAccumulator();
    accumulator.record(
      { endpoint: "/v2/api/for-you", outcome: "ok", durationMs: 25_000, queueMs: 0 },
      0,
    );
    const [row] = accumulator.drain();
    expect(row.histogram[HISTOGRAM_BIN_COUNT - 1]).toBe(1);
    expect(row.durationMaxMs).toBe(25_000);
  });
});

describe("addRowTotals", () => {
  it("adds totals and takes maxima", () => {
    const target = {
      bucketStart: 300,
      endpoint: "/v2/api/get-blog",
      outcome: "ok" as const,
      count: 2,
      durationSumMs: 100,
      durationMaxMs: 80,
      queueSumMs: 10,
      queueMaxMs: 5,
      histogram: emptyHistogram(),
    };
    target.histogram[1] = 1;
    const source = {
      ...target,
      count: 3,
      durationSumMs: 600,
      durationMaxMs: 400,
      queueSumMs: 0,
      queueMaxMs: 20,
      histogram: emptyHistogram(),
    };
    source.histogram[2] = 2;

    addRowTotals(target, source);

    expect(target).toMatchObject({
      count: 5,
      durationSumMs: 700,
      durationMaxMs: 400,
      queueSumMs: 10,
      queueMaxMs: 20,
    });
    expect(target.histogram[1]).toBe(1);
    expect(target.histogram[2]).toBe(2);
  });
});

describe("estimatePercentile", () => {
  it("interpolates within a bin", () => {
    const histogram = emptyHistogram();
    histogram[2] = 10; // ten samples <= 250ms, all lower bound is 100ms
    expect(estimatePercentile(histogram, 50, 250)).toBe(175);
    expect(estimatePercentile(histogram, 90, 250)).toBe(235);
  });

  it("crosses bins and ignores empty ones", () => {
    const histogram = emptyHistogram();
    histogram[0] = 5; // <= 50
    histogram[3] = 5; // 250..500
    expect(estimatePercentile(histogram, 50, 500)).toBe(50);
    expect(estimatePercentile(histogram, 75, 500)).toBe(375);
  });

  it("uses the observed maximum for the open ended bin", () => {
    const histogram = emptyHistogram();
    histogram[0] = 9;
    histogram[HISTOGRAM_BIN_COUNT - 1] = 1;
    expect(estimatePercentile(histogram, 95, 20_000)).toBe(15_000);
    expect(estimatePercentile(histogram, 99, 20_000)).toBe(19_000);
  });

  it("handles empty histograms and small maxima", () => {
    expect(estimatePercentile(emptyHistogram(), 50, 0)).toBe(0);
    const histogram = emptyHistogram();
    histogram[1] = 1;
    expect(estimatePercentile(histogram, 50, 70)).toBe(70);
  });

  it("returns all three estimates", () => {
    const histogram = emptyHistogram();
    histogram[1] = 100;
    expect(estimatePercentiles(histogram, 150)).toEqual({
      p50Ms: 75,
      p95Ms: 98,
      p99Ms: 100,
    });
  });
});
