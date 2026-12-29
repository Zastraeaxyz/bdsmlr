import {
  blogTagAffinity,
  listBlogActivity,
  PostType,
  SortField,
  SortOrder,
  type ListBlogActivityRequest,
  type ListBlogActivityResponse,
  type Post,
  type TagAffinityResponse,
} from "./api";
import { buildYearReview, type YearReview } from "./yearReview";

export const YEAR_REVIEW_PAGE_SIZE = 50;
export const YEAR_REVIEW_MAX_PAGES = 10;

const CACHE_PREFIX = "bbdsmlr.yearReview.v2";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export interface YearReviewProgress {
  phase: "posts" | "taste";
  pages: number;
  scanned: number;
  postsFound: number;
}

export interface YearReviewLoad {
  review: YearReview;
  truncated: boolean;
  scanned: number;
  fetchedAt: number;
}

type ListActivity = (
  request: ListBlogActivityRequest,
) => Promise<ListBlogActivityResponse>;
type FetchTagAffinity = (blogName: string) => Promise<TagAffinityResponse>;

export interface LoadYearReviewOptions {
  year: number;
  blogId: number;
  blogName: string;
  signal?: AbortSignal;
  onProgress?: (progress: YearReviewProgress) => void;
  listActivity?: ListActivity;
  tagAffinity?: FetchTagAffinity;
}

function abortError(): Error {
  const error = new Error("Aborted");
  error.name = "AbortError";
  return error;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError();
}

export function yearReviewCacheKey(blogId: number, year: number): string {
  return `${CACHE_PREFIX}:${blogId}:${year}`;
}

export function readCachedYearReview(
  blogId: number,
  year: number,
): YearReviewLoad | null {
  if (typeof localStorage === "undefined") return null;
  const key = yearReviewCacheKey(blogId, year);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      cachedAt?: unknown;
      load?: YearReviewLoad;
    };
    if (
      typeof parsed.cachedAt !== "number" ||
      !parsed.load ||
      !parsed.load.review ||
      parsed.load.review.year !== year
    ) {
      return null;
    }
    if (Date.now() - parsed.cachedAt > CACHE_TTL_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return parsed.load;
  } catch {
    return null;
  }
}

export function writeCachedYearReview(
  blogId: number,
  year: number,
  load: YearReviewLoad,
): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      yearReviewCacheKey(blogId, year),
      JSON.stringify({ cachedAt: Date.now(), load }),
    );
  } catch {
    // Storage can be full or disabled. The page still works without a cache.
  }
}

export async function loadYearReview(
  options: LoadYearReviewOptions,
): Promise<YearReviewLoad> {
  const { year, blogId, blogName, signal } = options;
  const listActivity = options.listActivity ?? listBlogActivity;
  const fetchAffinity = options.tagAffinity ?? blogTagAffinity;
  const startSec = Date.UTC(year, 0, 1) / 1000;
  const endSec = Date.UTC(year + 1, 0, 1) / 1000;

  let token: string | null = null;
  const requestedTokens = new Set<string>();
  const seenTimelineIds = new Set<number>();
  const seenPostIds = new Set<number>();
  const posts: Post[] = [];
  let pages = 0;
  let scanned = 0;
  let truncated = false;
  let reachedStart = false;

  while (pages < YEAR_REVIEW_MAX_PAGES) {
    throwIfAborted(signal);
    const currentToken: string | null = token;
    if (currentToken) requestedTokens.add(currentToken);
    const pageRequest: ListBlogActivityRequest = {
      blog_id: blogId,
      blog_name: blogName,
      sort_field: SortField.Date,
      order: SortOrder.Descending,
      post_types: [
        PostType.Text,
        PostType.Image,
        PostType.Video,
        PostType.Audio,
        PostType.Link,
        PostType.Chat,
        PostType.Quote,
      ],
      // `like`/`comment` keep the server on cursor pagination. Without them
      // `list-blog-activity` can loop on the same offset page forever.
      activity_kinds: ["post", "reblog", "like", "comment"],
      page: currentToken
        ? { page_size: YEAR_REVIEW_PAGE_SIZE, page_token: currentToken }
        : { page_size: YEAR_REVIEW_PAGE_SIZE },
      page_size: YEAR_REVIEW_PAGE_SIZE,
    };
    const data = await listActivity(pageRequest);
    if (data.error) throw new Error(data.error);
    pages += 1;
    const timeline = (data.timelineItems ?? [])
      .filter((item) => item.type === 1 && item.post)
      .map((item) => item.post as Post);
    scanned += timeline.length;
    let freshTimeline = 0;
    for (const post of timeline) {
      if (typeof post.id === "number" && !seenTimelineIds.has(post.id)) {
        seenTimelineIds.add(post.id);
        freshTimeline += 1;
      }
      const timestamp = post.createdAtUnix;
      if (typeof timestamp !== "number") continue;
      if (timestamp < startSec) {
        reachedStart = true;
        break;
      }
      if (timestamp >= endSec) continue;
      if (seenPostIds.has(post.id)) continue;
      seenPostIds.add(post.id);
      posts.push(post);
    }
    options.onProgress?.({
      phase: "posts",
      pages,
      scanned,
      postsFound: posts.length,
    });
    const nextToken = data.page?.nextPageToken ?? null;
    if (reachedStart) break;
    if (timeline.length < YEAR_REVIEW_PAGE_SIZE) break;
    if (!nextToken) break;
    if (nextToken === currentToken || requestedTokens.has(nextToken)) break;
    if (freshTimeline === 0) break;
    if (pages >= YEAR_REVIEW_MAX_PAGES) {
      truncated = true;
      break;
    }
    token = nextToken;
  }

  options.onProgress?.({
    phase: "taste",
    pages,
    scanned,
    postsFound: posts.length,
  });
  let affinity: TagAffinityResponse | null = null;
  try {
    throwIfAborted(signal);
    const response = await fetchAffinity(blogName);
    if (response && !response.error) affinity = response;
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
  }

  const review = buildYearReview({
    year,
    blogName,
    posts,
    affinity,
  });
  return {
    review,
    truncated,
    scanned,
    fetchedAt: Date.now(),
  };
}
