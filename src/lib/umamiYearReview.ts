import { RESERVED_TOP_LEVEL } from "./appRoutes";

export const UMAMI_DEFAULT_URL = "https://analytics.zanca.dev";
export const UMAMI_DEFAULT_WEBSITE_ID =
  "19de5ccc-4af5-4220-85ff-b83209ffa29e";

export interface UmamiConfig {
  url: string;
  websiteId: string;
  apiKey: string;
}

export function umamiConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): UmamiConfig | null {
  const apiKey = env.UMAMI_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    url: (env.UMAMI_API_URL?.trim() || UMAMI_DEFAULT_URL).replace(/\/+$/, ""),
    websiteId: env.UMAMI_WEBSITE_ID?.trim() || UMAMI_DEFAULT_WEBSITE_ID,
    apiKey,
  };
}

export interface SiteTotals {
  pageviews: number;
  visitors: number;
  visits: number;
  bounceRate: number;
  averageVisitSeconds: number;
}

export interface SiteShareItem {
  label: string;
  count: number;
  share: number;
}

export interface SiteCountryItem {
  code: string;
  name: string;
  count: number;
  share: number;
}

export interface SitePageItem {
  path: string;
  label: string;
  count: number;
  share: number;
}

export interface SiteEventItem {
  name: string;
  label: string;
  count: number;
}

export interface SiteEventStory {
  key: string;
  value: number;
  label: string;
}

export interface ScrollEstimate {
  /** Number of times visitors loaded more posts. */
  pages: number;
  metersPerPage: number;
  kilometers: number;
  miles: number;
}

/**
 * Rough estimate used for the year in review. Assumes a feed page of 20 posts
 * is about 520 CSS pixels per post at the browser's standard 96 pixels per
 * inch. This is meant to give a sense of scale, not an exact measurement.
 */
export const FEED_POSTS_PER_PAGE = 20;
export const ESTIMATED_POST_HEIGHT_PX = 520;
export const CSS_PIXELS_PER_INCH = 96;

export function estimateFeedScroll(pages: number): ScrollEstimate {
  const safePages = Number.isFinite(pages) && pages > 0 ? pages : 0;
  const metersPerPage =
    ((FEED_POSTS_PER_PAGE * ESTIMATED_POST_HEIGHT_PX) / CSS_PIXELS_PER_INCH) *
    0.0254;
  const meters = safePages * metersPerPage;
  const kilometers = meters / 1000;
  const miles = meters / 1609.344;
  return { pages: safePages, metersPerPage, kilometers, miles };
}

const EVENT_STORY_DEFINITIONS: Array<{ name: string; label: string }> = [
  { name: "media-open", label: "photos and videos opened full screen" },
  { name: "search", label: "searches started" },
  { name: "profile-tab", label: "profile tabs explored" },
  { name: "outbound-bdsmlr", label: "trips to BDSMLR" },
  { name: "reblog", label: "reblogs shared" },
  { name: "age-gate-accept", label: "visitors confirmed their age" },
  { name: "tag-click", label: "tags clicked" },
  { name: "rss-open", label: "RSS feeds opened" },
  { name: "compose-submit", label: "posts published or saved" },
  { name: "message-send", label: "messages sent" },
];

export function pickEventStories(
  events: Array<{ name: string; count: number }>,
  limit = 6,
): SiteEventStory[] {
  const counts = new Map<string, number>();
  for (const event of events) {
    counts.set(event.name, (counts.get(event.name) ?? 0) + event.count);
  }
  const stories: SiteEventStory[] = [];
  for (const definition of EVENT_STORY_DEFINITIONS) {
    if (stories.length >= limit) break;
    const value = counts.get(definition.name) ?? 0;
    if (value <= 0) continue;
    stories.push({
      key: definition.name,
      value,
      label: definition.label,
    });
  }
  return stories;
}

export interface SiteMonthItem {
  month: number;
  pageviews: number;
  visits: number;
}

export interface SiteHeatRow {
  weekday: number;
  hours: number[];
}

export interface SiteBusiestHour {
  weekday: number;
  hour: number;
  count: number;
}

export interface SiteYearReview {
  year: number;
  generatedAt: string;
  trackingSince: string | null;
  totals: SiteTotals;
  devices: {
    phone: number;
    computer: number;
    tablet: number;
    other: number;
    total: number;
    phoneShare: number;
    computerShare: number;
    tabletShare: number;
  };
  countries: SiteCountryItem[];
  countryCount: number;
  systems: SiteShareItem[];
  pages: SitePageItem[];
  blogs: SiteShareItem[];
  events: SiteEventItem[];
  eventStories: SiteEventStory[];
  scroll: ScrollEstimate;
  monthly: SiteMonthItem[];
  bestMonth: SiteMonthItem | null;
  activity: {
    rows: SiteHeatRow[];
    max: number;
    busiest: SiteBusiestHour | null;
    busiestWeekday: { weekday: number; count: number } | null;
    totalVisits: number;
  };
}

export interface SiteYearReviewInput {
  year: number;
  now?: Date;
  site?: unknown;
  stats?: unknown;
  paths?: unknown;
  countries?: unknown;
  devices?: unknown;
  systems?: unknown;
  events?: unknown;
  monthly?: unknown;
  weekly?: unknown;
}

export const STATIC_PAGE_LABELS: Record<string, string> = {
  "/": "Home page",
  "/home": "Following feed",
  "/login": "Sign in",
  "/liked": "Liked posts",
  "/messages": "Messages",
  "/settings": "Settings",
  "/compose": "New post",
  "/blog-search": "Blog search",
  "/for-you": "For you",
  "/activity": "Activity",
  "/queue": "Queue",
  "/drafts": "Drafts",
  "/invitations": "Invitations",
  "/blocked": "Blocked blogs",
  "/customize": "Customize blog",
  "/changelog": "Changelog",
  "/about": "About",
  "/following": "Following",
  "/search": "Search",
  "/2026": "Your 2026",
};

export const EVENT_LABELS: Record<string, string> = {
  "load-more": "Loaded more posts",
  "media-open": "Opened media",
  "search-results": "Saw search results",
  "post-view": "Viewed a post",
  "profile-tab": "Opened a profile tab",
  search: "Searched",
  "outbound-bdsmlr": "Opened BDSMLR",
  "sort-change": "Changed sorting",
  like: "Liked a post",
  "tag-click": "Clicked a tag",
  login: "Signed in or out",
  "age-gate-accept": "Passed the age gate",
  "cta-click": "Clicked a call to action",
  "post-open": "Opened a post link",
  "activity-filter": "Filtered activity",
  reblog: "Reblogged a post",
  "view-change": "Switched feed view",
  "engagement-open": "Opened the likes list",
  follow: "Followed or unfollowed a blog",
  "comments-open": "Opened comments",
  "rss-open": "Opened an RSS feed",
  "draft-action": "Changed a draft",
  "compose-submit": "Published or saved a post",
  "post-edit": "Edited a post",
  "message-send": "Sent a message",
  "message-image": "Sent an image",
  "invitation-connect": "Connected an invitation account",
  "conversation-action": "Changed a conversation",
  block: "Blocked or unblocked a blog",
  "age-gate-leave": "Left the age gate",
  "pwa-install": "Installed the app",
  "compose-failure": "A post failed to save",
  "comment-submit": "Posted a comment",
  "queue-action": "Changed the queue",
  "invitation-action": "Changed an invitation",
  "settings-save": "Saved settings",
  "post-edit-failure": "A post edit failed",
};

const REGION_NAMES =
  typeof Intl !== "undefined" && "DisplayNames" in Intl
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

export function countryName(code: string): string {
  const upper = code.trim().toUpperCase();
  if (!upper || upper === "ZZ") return "Unknown";
  try {
    return REGION_NAMES?.of(upper) ?? upper;
  } catch {
    return upper;
  }
}

export function eventLabel(name: string): string {
  const known = EVENT_LABELS[name];
  if (known) return known;
  const words = name.replace(/[-_]+/g, " ").trim();
  if (!words) return name;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function count(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value;
  }
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

function metricList(value: unknown): Array<{ x: string; y: number }> {
  if (!Array.isArray(value)) return [];
  const out: Array<{ x: string; y: number }> = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    if (typeof record.x !== "string") continue;
    const y = count(record.y);
    if (y <= 0) continue;
    out.push({ x: record.x, y });
  }
  return out;
}

function shareOf(value: number, total: number): number {
  if (total <= 0) return 0;
  return value / total;
}

function normalizePath(raw: string): string {
  let path = raw.split("?")[0].split("#")[0];
  if (!path.startsWith("/")) path = `/${path}`;
  path = path.replace(/\/+$/, "");
  if (!path) return "/";
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function profileNameFromPath(path: string): string | null {
  const match = /^\/([A-Za-z0-9_-]+)$/.exec(path);
  if (!match) return null;
  const name = match[1];
  if (RESERVED_TOP_LEVEL.has(name.toLowerCase())) return null;
  return name;
}

function normalizeSystem(name: string): string {
  const lower = name.trim().toLowerCase();
  if (!lower) return "Other";
  if (lower.startsWith("windows")) return "Windows";
  if (lower.startsWith("mac os") || lower.startsWith("macos") || lower === "mac") {
    return "macOS";
  }
  if (lower.startsWith("android")) return "Android";
  if (lower === "ios" || lower.startsWith("ios ")) return "iOS";
  if (lower.startsWith("chrome os") || lower.startsWith("chromeos")) {
    return "Chrome OS";
  }
  if (lower.startsWith("linux")) return "Linux";
  return name;
}

function deviceBucket(raw: string): "phone" | "computer" | "tablet" | "other" {
  const value = raw.trim().toLowerCase();
  if (value.includes("mobile") || value.includes("phone")) return "phone";
  if (value.includes("tablet")) return "tablet";
  if (
    value.includes("laptop") ||
    value.includes("desktop") ||
    value.includes("computer")
  ) {
    return "computer";
  }
  return "other";
}

function sortByCount<T extends { count: number; label?: string; name?: string }>(
  items: T[],
): T[] {
  return [...items].sort((left, right) => {
    if (right.count !== left.count) return right.count - left.count;
    return (left.label ?? left.name ?? "").localeCompare(
      right.label ?? right.name ?? "",
    );
  });
}

function parseMonthForYear(value: string, year: number): number | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  if (date.getUTCFullYear() !== year) return null;
  return date.getUTCMonth();
}

export function buildSiteYearReview(
  input: SiteYearReviewInput,
): SiteYearReview {
  const now = input.now ?? new Date();
  const year = input.year;

  const siteRecord =
    input.site && typeof input.site === "object"
      ? (input.site as Record<string, unknown>)
      : {};
  const trackingSince =
    typeof siteRecord.createdAt === "string" ? siteRecord.createdAt : null;

  const statsRecord =
    input.stats && typeof input.stats === "object"
      ? (input.stats as Record<string, unknown>)
      : {};
  const pageviews = count(statsRecord.pageviews);
  const visitors = count(statsRecord.visitors);
  const visits = count(statsRecord.visits);
  const bounces = count(statsRecord.bounces);
  const totaltime = count(statsRecord.totaltime);
  const totals: SiteTotals = {
    pageviews,
    visitors,
    visits,
    bounceRate: visits > 0 ? bounces / visits : 0,
    averageVisitSeconds: visits > 0 ? totaltime / visits : 0,
  };

  const deviceMetrics = metricList(input.devices);
  let phone = 0;
  let computer = 0;
  let tablet = 0;
  let other = 0;
  for (const item of deviceMetrics) {
    const bucket = deviceBucket(item.x);
    if (bucket === "phone") phone += item.y;
    else if (bucket === "computer") computer += item.y;
    else if (bucket === "tablet") tablet += item.y;
    else other += item.y;
  }
  const deviceTotal = phone + computer + tablet + other;
  const devices = {
    phone,
    computer,
    tablet,
    other,
    total: deviceTotal,
    phoneShare: shareOf(phone, deviceTotal),
    computerShare: shareOf(computer, deviceTotal),
    tabletShare: shareOf(tablet, deviceTotal),
  };

  const countryMetrics = metricList(input.countries);
  const countryTotal = countryMetrics.reduce((sum, item) => sum + item.y, 0);
  const countries = sortByCount(
    countryMetrics.map((item) => ({
      code: item.x.trim().toUpperCase(),
      name: countryName(item.x),
      count: item.y,
      share: shareOf(item.y, countryTotal),
    })),
  ).slice(0, 10);

  const systemMetrics = metricList(input.systems);
  const systemMap = new Map<string, number>();
  for (const item of systemMetrics) {
    const label = normalizeSystem(item.x);
    systemMap.set(label, (systemMap.get(label) ?? 0) + item.y);
  }
  const systemList = sortByCount(
    [...systemMap.entries()].map(([label, value]) => ({
      label,
      count: value,
    })),
  );
  const systemTotal = systemList.reduce((sum, item) => sum + item.count, 0);
  const systems = systemList.slice(0, 6).map((item) => ({
    ...item,
    share: shareOf(item.count, systemTotal),
  }));

  const pageMap = new Map<string, number>();
  const blogMap = new Map<string, number>();
  for (const item of metricList(input.paths)) {
    const path = normalizePath(item.x);
    if (STATIC_PAGE_LABELS[path]) {
      pageMap.set(path, (pageMap.get(path) ?? 0) + item.y);
      continue;
    }
    const profile = profileNameFromPath(path);
    if (profile) {
      blogMap.set(profile, (blogMap.get(profile) ?? 0) + item.y);
    } else {
      pageMap.set(path, (pageMap.get(path) ?? 0) + item.y);
    }
  }
  const pages = [...pageMap.entries()]
    .map(([path, value]) => ({
      path,
      label: STATIC_PAGE_LABELS[path] ?? path,
      count: value,
      share: shareOf(value, pageviews),
    }))
    .sort((left, right) => {
      if (right.count !== left.count) return right.count - left.count;
      return left.label.localeCompare(right.label);
    })
    .slice(0, 10);
  const blogs = [...blogMap.entries()]
    .map(([label, value]) => ({
      label,
      count: value,
      share: shareOf(value, pageviews),
    }))
    .sort((left, right) => {
      if (right.count !== left.count) return right.count - left.count;
      return left.label.localeCompare(right.label);
    })
    .slice(0, 10);

  const allEvents = metricList(input.events)
    .map((item) => ({
      name: item.x,
      label: eventLabel(item.x),
      count: item.y,
    }))
    .sort((left, right) => {
      if (right.count !== left.count) return right.count - left.count;
      return left.name.localeCompare(right.name);
    });
  const events = allEvents.slice(0, 12);
  const eventStories = pickEventStories(allEvents);
  const loadMoreCount =
    allEvents.find((event) => event.name === "load-more")?.count ?? 0;
  const scroll = estimateFeedScroll(loadMoreCount);

  const monthlyRecord =
    input.monthly && typeof input.monthly === "object"
      ? (input.monthly as Record<string, unknown>)
      : {};
  const monthly: SiteMonthItem[] = Array.from({ length: 12 }, (_, month) => ({
    month,
    pageviews: 0,
    visits: 0,
  }));
  for (const point of metricList(monthlyRecord.pageviews)) {
    const month = parseMonthForYear(point.x, year);
    if (month === null) continue;
    monthly[month].pageviews += point.y;
  }
  for (const point of metricList(monthlyRecord.sessions)) {
    const month = parseMonthForYear(point.x, year);
    if (month === null) continue;
    monthly[month].visits += point.y;
  }
  let bestMonth: SiteMonthItem | null = null;
  for (const item of monthly) {
    if (item.pageviews <= 0) continue;
    if (!bestMonth || item.pageviews > bestMonth.pageviews) bestMonth = item;
  }

  const weeklyRaw = Array.isArray(input.weekly) ? input.weekly : [];
  const bySourceWeekday: number[][] = [];
  for (let sourceWeekday = 0; sourceWeekday < 7; sourceWeekday += 1) {
    const sourceRow = Array.isArray(weeklyRaw[sourceWeekday])
      ? (weeklyRaw[sourceWeekday] as unknown[])
      : [];
    bySourceWeekday.push(
      Array.from({ length: 24 }, (_, hour) => count(sourceRow[hour])),
    );
  }
  const rows: SiteHeatRow[] = [];
  for (let weekday = 0; weekday < 7; weekday += 1) {
    // Umami returns Sunday first. Keep the display Monday first.
    const sourceWeekday = (weekday + 1) % 7;
    rows.push({ weekday, hours: [...bySourceWeekday[sourceWeekday]] });
  }
  let max = 0;
  let busiest: SiteBusiestHour | null = null;
  let totalVisits = 0;
  let busiestWeekday: { weekday: number; count: number } | null = null;
  for (const row of rows) {
    let weekdayTotal = 0;
    for (let hour = 0; hour < 24; hour += 1) {
      const value = row.hours[hour] ?? 0;
      weekdayTotal += value;
      totalVisits += value;
      if (value > max) {
        max = value;
        busiest = { weekday: row.weekday, hour, count: value };
      }
    }
    if (
      weekdayTotal > 0 &&
      (!busiestWeekday || weekdayTotal > busiestWeekday.count)
    ) {
      busiestWeekday = { weekday: row.weekday, count: weekdayTotal };
    }
  }

  return {
    year,
    generatedAt: now.toISOString(),
    trackingSince,
    totals,
    devices,
    countries,
    countryCount: countryMetrics.length,
    systems,
    pages,
    blogs,
    events,
    eventStories,
    scroll,
    monthly,
    bestMonth,
    activity: { rows, max, busiest, busiestWeekday, totalVisits },
  };
}

export interface FetchUmamiOptions {
  year: number;
  config: UmamiConfig;
  now?: Date;
  fetchImpl?: typeof fetch;
}

async function fetchJson(
  fetchImpl: typeof fetch,
  url: string,
  apiKey: string,
): Promise<unknown> {
  const response = await fetchImpl(url, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
  });
  if (!response.ok) {
    throw new Error(`Umami responded with HTTP ${response.status}`);
  }
  return response.json();
}

export async function fetchUmamiSiteYearReview(
  options: FetchUmamiOptions,
): Promise<SiteYearReview> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const { config, year } = options;
  const base = `${config.url.replace(/\/+$/, "")}/api/websites/${encodeURIComponent(
    config.websiteId,
  )}`;
  const startAt = Date.UTC(year, 0, 1);
  const endAt = Date.UTC(year + 1, 0, 1);
  const range = `startAt=${startAt}&endAt=${endAt}`;
  const urls = {
    site: base,
    stats: `${base}/stats?${range}`,
    paths: `${base}/metrics?${range}&type=path&limit=100`,
    countries: `${base}/metrics?${range}&type=country&limit=100`,
    devices: `${base}/metrics?${range}&type=device&limit=20`,
    systems: `${base}/metrics?${range}&type=os&limit=20`,
    events: `${base}/metrics?${range}&type=event&limit=40`,
    monthly: `${base}/pageviews?${range}&unit=month&timezone=UTC`,
    weekly: `${base}/sessions/weekly?${range}&timezone=UTC`,
  } as const;

  const optionalKeys = [
    "site",
    "paths",
    "countries",
    "devices",
    "systems",
    "events",
    "monthly",
    "weekly",
  ] as const;

  const optionalPromises = optionalKeys.map((key) =>
    fetchJson(fetchImpl, urls[key], config.apiKey).catch(() => null),
  );
  const statsPromise = fetchJson(fetchImpl, urls.stats, config.apiKey);
  const [stats, ...optionalValues] = await Promise.all([
    statsPromise,
    ...optionalPromises,
  ]);
  const optional: Record<string, unknown> = {};
  optionalKeys.forEach((key, index) => {
    optional[key] = optionalValues[index];
  });

  return buildSiteYearReview({
    year,
    now: options.now,
    site: optional.site,
    stats,
    paths: optional.paths,
    countries: optional.countries,
    devices: optional.devices,
    systems: optional.systems,
    events: optional.events,
    monthly: optional.monthly,
    weekly: optional.weekly,
  });
}
