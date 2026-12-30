import { describe, expect, it } from "vitest";
import {
  buildSiteYearReview,
  countryName,
  estimateFeedScroll,
  eventLabel,
  fetchUmamiSiteYearReview,
  pickEventStories,
  umamiConfigFromEnv,
  type UmamiConfig,
} from "./umamiYearReview";

const NOW = new Date("2026-12-29T12:00:00Z");

function baseInput() {
  const weekly = Array.from({ length: 7 }, () =>
    Array.from({ length: 24 }, () => 0),
  );
  // Umami rows are Sunday first: Monday is index 1, Sunday is index 0.
  weekly[1][3] = 120;
  weekly[0][14] = 90;
  weekly[2][0] = 10;

  return {
    year: 2026,
    now: NOW,
    site: { name: "bdsmlr", createdAt: "2026-07-29T19:31:35.955Z" },
    stats: {
      pageviews: 1000,
      visitors: 200,
      visits: 300,
      bounces: 30,
      totaltime: 18000,
    },
    devices: [
      { x: "mobile", y: 120 },
      { x: "laptop", y: 50 },
      { x: "desktop", y: 20 },
      { x: "tablet", y: 10 },
    ],
    countries: [
      { x: "US", y: 100 },
      { x: "CA", y: 50 },
      { x: "DE", y: 30 },
      { x: "ZZ", y: 10 },
    ],
    systems: [
      { x: "Windows 10", y: 40 },
      { x: "Windows 11", y: 10 },
      { x: "iOS", y: 60 },
      { x: "Android OS", y: 30 },
      { x: "Mac OS", y: 20 },
    ],
    paths: [
      { x: "/", y: 100 },
      { x: "/login/", y: 50 },
      { x: "/Alice", y: 40 },
      { x: "/2026", y: 10 },
      { x: "/Bob", y: 30 },
      { x: "/assets", y: 5 },
    ],
    events: [
      { x: "load-more", y: 50 },
      { x: "search", y: 20 },
      { x: "made-up", y: 5 },
    ],
    monthly: {
      pageviews: [
        { x: "2026-01-01T00:00:00Z", y: 100 },
        { x: "2026-02-01T00:00:00Z", y: 200 },
        { x: "2026-12-01T00:00:00Z", y: 500 },
        { x: "2025-12-01T00:00:00Z", y: 999 },
      ],
      sessions: [
        { x: "2026-01-01T00:00:00Z", y: 10 },
        { x: "2026-12-01T00:00:00Z", y: 50 },
      ],
    },
    weekly,
  };
}

describe("countryName and eventLabel", () => {
  it("turns country codes into readable names", () => {
    expect(countryName("US")).toBe("United States");
    expect(countryName("DE")).toBe("Germany");
    expect(countryName("ZZ")).toBe("Unknown");
  });

  it("maps known event names and prettifies the rest", () => {
    expect(eventLabel("load-more")).toBe("Loaded more posts");
    expect(eventLabel("made-up-action")).toBe("Made up action");
  });
});

describe("buildSiteYearReview", () => {
  it("summarises totals, averages, and devices", () => {
    const review = buildSiteYearReview(baseInput());
    expect(review.year).toBe(2026);
    expect(review.generatedAt).toBe(NOW.toISOString());
    expect(review.trackingSince).toBe("2026-07-29T19:31:35.955Z");
    expect(review.totals.pageviews).toBe(1000);
    expect(review.totals.bounceRate).toBeCloseTo(0.1);
    expect(review.totals.averageVisitSeconds).toBe(60);
    expect(review.devices.phone).toBe(120);
    expect(review.devices.computer).toBe(70);
    expect(review.devices.tablet).toBe(10);
    expect(review.devices.total).toBe(200);
    expect(review.devices.phoneShare).toBeCloseTo(0.6);
    expect(review.devices.computerShare).toBeCloseTo(0.35);
    expect(review.devices.tabletShare).toBeCloseTo(0.05);
  });

  it("sorts countries and normalises systems", () => {
    const review = buildSiteYearReview(baseInput());
    expect(review.countryCount).toBe(4);
    expect(review.countries[0]).toMatchObject({
      code: "US",
      name: "United States",
      count: 100,
    });
    expect(review.countries[0].share).toBeCloseTo(100 / 190);
    expect(review.countries[1]).toMatchObject({ code: "CA", name: "Canada" });
    expect(review.countries.at(-1)).toMatchObject({
      code: "ZZ",
      name: "Unknown",
    });

    expect(review.systems.map((item) => item.label)).toEqual([
      "iOS",
      "Windows",
      "Android",
      "macOS",
    ]);
    const windows = review.systems.find((item) => item.label === "Windows");
    expect(windows?.count).toBe(50);
    expect(windows?.share).toBeCloseTo(50 / 160);
  });

  it("keeps static pages and blogs apart", () => {
    const review = buildSiteYearReview(baseInput());
    expect(review.pages[0]).toMatchObject({
      path: "/",
      label: "Home page",
      count: 100,
    });
    expect(review.pages.find((item) => item.path === "/login")?.label).toBe(
      "Sign in",
    );
    expect(review.pages.find((item) => item.path === "/2026")?.label).toBe(
      "Your 2026",
    );
    expect(review.pages.find((item) => item.path === "/Alice")).toBeUndefined();
    expect(review.blogs.slice(0, 2)).toEqual([
      { label: "Alice", count: 40, share: 40 / 1000 },
      { label: "Bob", count: 30, share: 30 / 1000 },
    ]);
    expect(review.blogs.some((item) => item.label === "assets")).toBe(false);
  });

  it("labels events and builds monthly series", () => {
    const review = buildSiteYearReview(baseInput());
    expect(review.events.slice(0, 2)).toEqual([
      { name: "load-more", label: "Loaded more posts", count: 50 },
      { name: "search", label: "Searched", count: 20 },
    ]);
    expect(review.events[2]).toEqual({
      name: "made-up",
      label: "Made up",
      count: 5,
    });
    expect(review.eventStories).toEqual([
      { key: "search", value: 20, label: "searches started" },
    ]);
    expect(review.scroll.pages).toBe(50);
    expect(review.scroll.kilometers).toBeCloseTo(
      estimateFeedScroll(50).kilometers,
      5,
    );
    expect(review.scroll.miles).toBeCloseTo(
      estimateFeedScroll(50).miles,
      5,
    );

    expect(review.monthly).toHaveLength(12);
    expect(review.monthly[0]).toEqual({
      month: 0,
      pageviews: 100,
      visits: 10,
    });
    expect(review.monthly[1]).toEqual({
      month: 1,
      pageviews: 200,
      visits: 0,
    });
    expect(review.monthly[11]).toEqual({
      month: 11,
      pageviews: 500,
      visits: 50,
    });
    expect(review.bestMonth).toEqual({
      month: 11,
      pageviews: 500,
      visits: 50,
    });
  });

  it("reorders weekly rows to Monday first and finds the busiest hour", () => {
    const review = buildSiteYearReview(baseInput());
    expect(review.activity.rows[0].weekday).toBe(0);
    expect(review.activity.rows[0].hours[3]).toBe(120);
    expect(review.activity.rows[6].weekday).toBe(6);
    expect(review.activity.rows[6].hours[14]).toBe(90);
    expect(review.activity.max).toBe(120);
    expect(review.activity.busiest).toEqual({
      weekday: 0,
      hour: 3,
      count: 120,
    });
    expect(review.activity.totalVisits).toBe(220);
    expect(review.activity.busiestWeekday).toEqual({
      weekday: 0,
      count: 120,
    });
  });

  it("handles empty data without throwing", () => {
    const review = buildSiteYearReview({ year: 2026, now: NOW });
    expect(review.totals.pageviews).toBe(0);
    expect(review.bestMonth).toBeNull();
    expect(review.activity.busiest).toBeNull();
    expect(review.activity.busiestWeekday).toBeNull();
    expect(review.devices.total).toBe(0);
    expect(review.countries).toEqual([]);
    expect(review.systems).toEqual([]);
    expect(review.eventStories).toEqual([]);
    expect(review.scroll.pages).toBe(0);
    expect(review.scroll.kilometers).toBe(0);
  });
});

describe("estimateFeedScroll", () => {
  it("estimates metres and miles from loaded pages", () => {
    const one = estimateFeedScroll(1);
    expect(one.metersPerPage).toBeCloseTo(2.7517, 3);
    expect(one.kilometers).toBeCloseTo(0.0027517, 5);
    const many = estimateFeedScroll(26049);
    expect(many.pages).toBe(26049);
    expect(many.kilometers).toBeCloseTo(26049 * 2.7517 / 1000, 1);
    expect(many.miles).toBeCloseTo(many.kilometers * 0.621371, 1);
    expect(estimateFeedScroll(-5).pages).toBe(0);
  });
});

describe("pickEventStories", () => {
  it("picks the most interesting stories in order", () => {
    const stories = pickEventStories(
      [
        { name: "reblog", count: 296 },
        { name: "search", count: 3868 },
        { name: "media-open", count: 12180 },
        { name: "made-up", count: 99999 },
        { name: "age-gate-accept", count: 1106 },
      ],
      3,
    );
    expect(stories).toEqual([
      {
        key: "media-open",
        value: 12180,
        label: "photos and videos opened full screen",
      },
      { key: "search", value: 3868, label: "searches started" },
      { key: "reblog", value: 296, label: "reblogs shared" },
    ]);
  });

  it("skips events with no recorded count", () => {
    expect(pickEventStories([{ name: "rss-open", count: 0 }])).toEqual([]);
  });
});

describe("umamiConfigFromEnv", () => {
  it("requires an API key and uses defaults for the rest", () => {
    expect(umamiConfigFromEnv({})).toBeNull();
    expect(umamiConfigFromEnv({ UMAMI_API_KEY: "  " })).toBeNull();
    expect(umamiConfigFromEnv({ UMAMI_API_KEY: "secret" })).toEqual({
      apiKey: "secret",
      url: "https://analytics.zanca.dev",
      websiteId: "19de5ccc-4af5-4220-85ff-b83209ffa29e",
    });
    expect(
      umamiConfigFromEnv({
        UMAMI_API_KEY: "secret",
        UMAMI_API_URL: "https://umami.example.com/",
        UMAMI_WEBSITE_ID: "site-1",
      }),
    ).toEqual({
      apiKey: "secret",
      url: "https://umami.example.com",
      websiteId: "site-1",
    });
  });
});

describe("fetchUmamiSiteYearReview", () => {
  const config: UmamiConfig = {
    url: "https://umami.example.com",
    websiteId: "site-1",
    apiKey: "secret",
  };

  it("requests every section with the API key and parses the result", async () => {
    const seen: Array<{ url: string; auth: string | null }> = [];
    const fixtures: Record<string, unknown> = {
      "/api/websites/site-1/stats": {
        pageviews: 10,
        visitors: 4,
        visits: 5,
        bounces: 1,
        totaltime: 100,
      },
      "/api/websites/site-1/metrics": [],
    };
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      seen.push({ url, auth: headers.get("authorization") });
      const parsed = new URL(url);
      const key = `${parsed.pathname}`;
      const type = parsed.searchParams.get("type");
      let body: unknown = fixtures[key] ?? null;
      if (key.endsWith("/metrics")) {
        body = type === "event" ? [{ x: "search", y: 3 }] : [];
      } else if (key.endsWith("/pageviews")) {
        body = {
          pageviews: [{ x: "2026-12-01T00:00:00Z", y: 10 }],
          sessions: [{ x: "2026-12-01T00:00:00Z", y: 5 }],
        };
      } else if (key.endsWith("/sessions/weekly")) {
        body = Array.from({ length: 7 }, () =>
          Array.from({ length: 24 }, () => 0),
        );
      } else if (key === "/api/websites/site-1") {
        body = { createdAt: "2026-07-29T19:31:35.955Z" };
      }
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const review = await fetchUmamiSiteYearReview({
      year: 2026,
      config,
      now: NOW,
      fetchImpl,
    });
    expect(review.totals.pageviews).toBe(10);
    expect(review.events).toEqual([
      { name: "search", label: "Searched", count: 3 },
    ]);
    expect(review.eventStories).toEqual([
      { key: "search", value: 3, label: "searches started" },
    ]);
    expect(review.bestMonth?.month).toBe(11);
    expect(seen.length).toBe(9);
    for (const entry of seen) {
      expect(entry.auth).toBe("Bearer secret");
      if (!entry.url.endsWith("/api/websites/site-1")) {
        expect(entry.url).toContain(`startAt=${Date.UTC(2026, 0, 1)}`);
        expect(entry.url).toContain(`endAt=${Date.UTC(2027, 0, 1)}`);
      }
    }
    const weekly = seen.find((entry) => entry.url.includes("sessions/weekly"));
    expect(weekly?.url).toContain("timezone=UTC");
  });

  it("ignores optional endpoint failures", async () => {
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/stats?")) throw new Error("unreachable");
      if (url.includes("/stats?")) {
        return new Response(
          JSON.stringify({ pageviews: 5, visitors: 2, visits: 2 }),
          { status: 200 },
        );
      }
      return new Response("nope", { status: 500 });
    }) as typeof fetch;
    const review = await fetchUmamiSiteYearReview({
      year: 2026,
      config,
      fetchImpl,
    });
    expect(review.totals.pageviews).toBe(5);
    expect(review.events).toEqual([]);
    expect(review.countries).toEqual([]);
  });

  it("throws when stats themselves fail", async () => {
    const fetchImpl = (async () =>
      new Response("nope", { status: 401 })) as typeof fetch;
    await expect(
      fetchUmamiSiteYearReview({ year: 2026, config, fetchImpl }),
    ).rejects.toThrow("HTTP 401");
  });
});
