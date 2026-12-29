import type { APIEvent } from "@solidjs/start/server";
import {
  fetchUmamiSiteYearReview,
  umamiConfigFromEnv,
  type SiteYearReview,
} from "~/lib/umamiYearReview";
import { YEAR_REVIEW_YEAR } from "~/lib/yearReview";

const CACHE_TTL_MS = 10 * 60 * 1000;

let cached: { year: number; fetchedAt: number; data: SiteYearReview } | null =
  null;
let inflight: { year: number; promise: Promise<SiteYearReview> } | null = null;

async function loadYearReview(year: number): Promise<SiteYearReview> {
  const now = Date.now();
  if (cached && cached.year === year && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }
  if (inflight && inflight.year === year) return inflight.promise;
  const config = umamiConfigFromEnv();
  if (!config) {
    throw new Error("Umami analytics is not configured. Set UMAMI_API_KEY.");
  }
  const promise = (async () => {
    try {
      const data = await fetchUmamiSiteYearReview({ year, config });
      cached = { year, fetchedAt: Date.now(), data };
      return data;
    } finally {
      if (inflight?.year === year) inflight = null;
    }
  })();
  inflight = { year, promise };
  return promise;
}

function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

export async function GET(_event: APIEvent) {
  try {
    const data = await loadYearReview(YEAR_REVIEW_YEAR);
    return jsonResponse(data, 200, {
      "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
    });
  } catch (error) {
    console.error("[year-review] Could not load Umami site stats:", error);
    if (cached && cached.year === YEAR_REVIEW_YEAR) {
      return jsonResponse(cached.data, 200, {
        "Cache-Control": "no-store",
        "X-Year-Review-Stale": "1",
      });
    }
    return jsonResponse(
      { error: "Site stats are not available right now." },
      503,
    );
  }
}
