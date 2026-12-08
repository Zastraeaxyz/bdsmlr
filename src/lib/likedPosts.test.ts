import { describe, expect, it, vi } from "vitest";
import {
  fetchLikedPage,
  likedPostsFromResponse,
  parseSort,
  serializeSort,
} from "./likedPosts";
import {
  SortField,
  SortOrder,
  type ListBlogActivityRequest,
  type ListBlogActivityResponse,
  type Post,
} from "./api";

function post(id: number, createdAtUnix = id): Post {
  return { id, createdAtUnix };
}

function page(
  posts: Post[],
  nextPageToken?: string,
): ListBlogActivityResponse {
  return {
    posts,
    page: nextPageToken ? { nextPageToken } : {},
  };
}

describe("likedPostsFromResponse", () => {
  it("reads likes from posts", () => {
    expect(likedPostsFromResponse(page([post(1), post(2)]))).toHaveLength(2);
  });

  it("falls back to Likes clusters and ignores comments and own posts", () => {
    const data: ListBlogActivityResponse = {
      timelineItems: [
        { type: 1, post: post(10) },
        {
          type: 2,
          cluster: { label: "Comments", interactions: [post(20)] },
        },
        {
          type: 2,
          cluster: { label: "Likes", interactions: [post(30), post(31)] },
        },
      ],
    };
    expect(likedPostsFromResponse(data).map((item) => item.id)).toEqual([
      30, 31,
    ]);
  });

  it("does not return the same post twice when posts and clusters mirror", () => {
    const data: ListBlogActivityResponse = {
      posts: [post(1), post(2)],
      timelineItems: [
        { type: 2, cluster: { label: "Likes", interactions: [post(1)] } },
      ],
    };
    expect(likedPostsFromResponse(data).map((item) => item.id)).toEqual([1, 2]);
  });
});

describe("fetchLikedPage", () => {
  it("requests a page for each sort order and reports the next token", async () => {
    const fetcher = vi.fn().mockResolvedValue(page([post(1)], "next"));
    const seen = new Set<number>();

    const result = await fetchLikedPage({
      blogId: 42,
      sortField: SortField.Date,
      sortOrder: SortOrder.Ascending,
      seen,
      fetcher,
    });

    const request = fetcher.mock.calls[0][0] as ListBlogActivityRequest;
    expect(request.order).toBe(SortOrder.Ascending);
    expect(request.sort_field).toBe(SortField.Date);
    expect(request.activity_kinds).toEqual(["like"]);
    expect(request.page).toEqual({ page_size: 20 });
    expect(request.page_size).toBe(20);
    expect(result.posts.map((item) => item.id)).toEqual([1]);
    expect(result.nextPageToken).toBe("next");
    expect(result.exhausted).toBe(false);
    expect(seen.has(1)).toBe(true);
  });

  it("collects more than one page for newest and oldest", async () => {
    for (const order of [SortOrder.Descending, SortOrder.Ascending]) {
      const first = Array.from({ length: 5 }, (_, index) => post(index + 1));
      const second = Array.from({ length: 4 }, (_, index) => post(index + 6));
      const fetcher = vi
        .fn()
        .mockResolvedValueOnce(page(first, "token-2"))
        .mockResolvedValueOnce(page(second));

      const seen = new Set<number>();
      const seenTokens = new Set<string>();
      const pageOne = await fetchLikedPage({
        blogId: 42,
        sortField: SortField.Date,
        sortOrder: order,
        seen,
        seenTokens,
        fetcher,
      });
      const pageTwo = await fetchLikedPage({
        blogId: 42,
        sortField: SortField.Date,
        sortOrder: order,
        pageToken: pageOne.nextPageToken,
        seen,
        seenTokens,
        fetcher,
      });

      const collected = [...pageOne.posts, ...pageTwo.posts];
      expect(collected).toHaveLength(9);
      expect(new Set(collected.map((item) => item.id)).size).toBe(9);
      expect(pageOne.exhausted).toBe(false);
      expect(pageTwo.exhausted).toBe(true);
      expect(pageTwo.nextPageToken).toBeNull();

      const secondRequest = fetcher.mock.calls[1][0] as ListBlogActivityRequest;
      expect(secondRequest.order).toBe(order);
      expect(secondRequest.page).toEqual({
        page_size: 20,
        page_token: "token-2",
      });
    }
  });

  it("stops when the server repeats the same token and page", async () => {
    const fetcher = vi.fn().mockResolvedValue(page([post(1)], "same"));
    const seen = new Set<number>();
    const seenTokens = new Set<string>();

    const first = await fetchLikedPage({
      blogId: 42,
      sortField: SortField.Date,
      sortOrder: SortOrder.Descending,
      seen,
      seenTokens,
      fetcher,
    });
    const second = await fetchLikedPage({
      blogId: 42,
      sortField: SortField.Date,
      sortOrder: SortOrder.Descending,
      pageToken: "same",
      seen,
      seenTokens,
      fetcher,
    });

    expect(first.exhausted).toBe(false);
    expect(second.posts).toEqual([]);
    expect(second.exhausted).toBe(true);
    expect(second.nextPageToken).toBeNull();
  });

  it("stops when a page only contains posts already shown", async () => {
    const fetcher = vi.fn().mockResolvedValue(page([post(7)], "fresh-token"));
    const seen = new Set<number>([7]);

    const result = await fetchLikedPage({
      blogId: 42,
      sortField: SortField.Date,
      sortOrder: SortOrder.Descending,
      seen,
      fetcher,
    });

    expect(result.posts).toEqual([]);
    expect(result.exhausted).toBe(true);
    expect(result.nextPageToken).toBeNull();
  });
});

describe("liked sort URL parameter", () => {
  it("round-trips supported sort values", () => {
    expect(parseSort(serializeSort(SortField.Date, SortOrder.Ascending))).toEqual(
      { field: SortField.Date, order: SortOrder.Ascending },
    );
    expect(
      parseSort(serializeSort(SortField.Date, SortOrder.Descending)),
    ).toEqual({ field: SortField.Date, order: SortOrder.Descending });
  });

  it("ignores invalid values", () => {
    expect(parseSort(undefined)).toBeNull();
    expect(parseSort("")).toBeNull();
    expect(parseSort("newest")).toBeNull();
    expect(parseSort("1-3")).toBeNull();
    expect(parseSort("0-2")).toBeNull();
  });
});
