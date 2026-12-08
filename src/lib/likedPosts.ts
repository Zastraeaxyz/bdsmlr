import {
  listBlogActivity,
  SortOrder,
  type ListBlogActivityRequest,
  type ListBlogActivityResponse,
  type Post,
} from "./api";

/**
 * BDSMLR returns a whole activity page for the liked feed, often far more than
 * the requested size (roughly 40-115 posts). Keep the request size small; the
 * server uses the token, not `page_size`, to decide what comes next.
 */
export const LIKED_PAGE_SIZE = 20;

/**
 * Likes-only requests still use the likes cursor. `post`/`reblog` are left out
 * on purpose: the liked feed only wants posts the blog liked, and the likes
 * cursor advances correctly on its own.
 */
export const LIKED_ACTIVITY_KINDS = ["like"] as const;

const POST_TYPES = [1, 2, 3, 4, 5, 6, 7];

type LikedFetcher = (
  request: ListBlogActivityRequest,
) => Promise<ListBlogActivityResponse>;

function isLikesCluster(label: string | undefined): boolean {
  const normalized = (label ?? "").trim().toLowerCase();
  return normalized === "likes" || normalized === "like";
}

/**
 * Pull the liked posts out of a `list-blog-activity` response. Likes-only
 * responses put them in `posts` and also mirror them in a type-2 "Likes"
 * cluster; older or merged responses may only have the cluster. Both are
 * handled, and the result never repeats a post id.
 */
export function likedPostsFromResponse(
  data: ListBlogActivityResponse,
): Post[] {
  const direct = (data.posts ?? []).filter(Boolean);
  const clustered = (data.timelineItems ?? [])
    .filter((item) => item.type === 2 && isLikesCluster(item.cluster?.label))
    .flatMap((item) => item.cluster?.interactions ?? [])
    .filter(Boolean);

  const seen = new Set<number>();
  const posts: Post[] = [];
  for (const post of [...direct, ...clustered]) {
    if (!post || typeof post.id !== "number" || seen.has(post.id)) continue;
    seen.add(post.id);
    posts.push(post);
  }
  return posts;
}

export interface LikedPageOptions {
  blogId: number;
  sortField: number;
  sortOrder: number;
  pageToken?: string | null;
  /** Ids already shown. Mutated with the fresh posts from this page. */
  seen: Set<number>;
  /** Tokens already used, to catch a server that echoes a cursor. */
  seenTokens?: Set<string>;
  pageSize?: number;
  fetcher?: LikedFetcher;
}

export interface LikedPageResult {
  /** Posts from this page that were not shown before. */
  posts: Post[];
  nextPageToken: string | null;
  /** True when there is nothing older to fetch. */
  exhausted: boolean;
  /** Number of liked posts the server returned, before deduplication. */
  rawCount: number;
}

/**
 * Fetch one page of liked posts and decide whether another page exists.
 *
 * BDSMLR can keep returning a token after the last page, so a token alone is
 * not proof that more posts exist. A page that only repeats posts (or repeats
 * the token used to request it) ends the feed.
 */
export async function fetchLikedPage(
  options: LikedPageOptions,
): Promise<LikedPageResult> {
  const fetcher = options.fetcher ?? listBlogActivity;
  const pageSize = options.pageSize ?? LIKED_PAGE_SIZE;
  const token = options.pageToken || null;

  const data = await fetcher({
    blog_id: options.blogId,
    sort_field: options.sortField,
    order: options.sortOrder,
    post_types: POST_TYPES,
    activity_kinds: [...LIKED_ACTIVITY_KINDS],
    page: token
      ? { page_size: pageSize, page_token: token }
      : { page_size: pageSize },
    page_size: pageSize,
  });

  if (data.error) throw new Error(data.error);

  const extracted = likedPostsFromResponse(data);
  const posts = extracted.filter((post) => !options.seen.has(post.id));
  for (const post of posts) options.seen.add(post.id);

  const nextPageToken = data.page?.nextPageToken ?? null;
  const repeatedToken =
    nextPageToken !== null &&
    (nextPageToken === token || options.seenTokens?.has(nextPageToken) === true);

  if (nextPageToken) options.seenTokens?.add(nextPageToken);

  const exhausted =
    posts.length === 0 || nextPageToken === null || repeatedToken;

  return {
    posts,
    nextPageToken: exhausted ? null : nextPageToken,
    exhausted,
    rawCount: extracted.length,
  };
}

/** Serialize the sort dropdown selection for the `sort` query parameter. */
export function serializeSort(field: number, order: number): string {
  return `${field}-${order}`;
}

/** Parse `sort=field-order` from the URL, ignoring junk. */
export function parseSort(
  value: unknown,
): { field: number; order: number } | null {
  if (typeof value !== "string") return null;
  const match = /^(\d+)-(\d+)$/.exec(value);
  if (!match) return null;
  const field = Number(match[1]);
  const order = Number(match[2]);
  if (!Number.isInteger(field) || field <= 0) return null;
  if (order !== SortOrder.Ascending && order !== SortOrder.Descending) {
    return null;
  }
  return { field, order };
}
