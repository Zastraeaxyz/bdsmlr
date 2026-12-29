import { describe, expect, it } from "vitest";
import type {
  ListBlogActivityRequest,
  ListBlogActivityResponse,
  TagAffinityResponse,
} from "./api";
import {
  loadYearReview,
  YEAR_REVIEW_MAX_PAGES,
  YEAR_REVIEW_PAGE_SIZE,
} from "./yearReviewFetch";

function unix(month: number, day: number): number {
  return Date.UTC(2026, month, day, 12, 0, 0) / 1000;
}

function timelinePage(
  posts: Array<{ id: number; createdAtUnix: number; tags?: string[] }>,
  nextToken?: string,
): ListBlogActivityResponse {
  return {
    timelineItems: posts.map((post) => ({
      type: 1,
      post: {
        id: post.id,
        blogName: "MyBlog",
        type: 2,
        createdAtUnix: post.createdAtUnix,
        tags: post.tags,
      },
    })),
    page: nextToken ? { nextPageToken: nextToken } : {},
  };
}

function fullPage(
  startId: number,
  createdAtUnix: number,
  nextToken?: string,
): ListBlogActivityResponse {
  return timelinePage(
    Array.from({ length: YEAR_REVIEW_PAGE_SIZE }, (_, index) => ({
      id: startId + index,
      createdAtUnix,
    })),
    nextToken,
  );
}

const EMPTY_AFFINITY: TagAffinityResponse = { tagAffinity: { all: {} } };

describe("loadYearReview", () => {
  it("collects posts within the year and stops at the year boundary", async () => {
    const requested: ListBlogActivityRequest[] = [];
    const pages: ListBlogActivityResponse[] = [
      timelinePage(
        [
          ...Array.from({ length: YEAR_REVIEW_PAGE_SIZE - 1 }, (_, index) => ({
            id: 101 + index,
            createdAtUnix: unix(11, 20),
            tags: ["Late"],
          })),
          { id: 999, createdAtUnix: unix(0, 2), tags: ["Early"] },
        ],
        "page-2",
      ),
      timelinePage(
        [
          { id: 121, createdAtUnix: Date.UTC(2025, 11, 31) / 1000 },
          { id: 122, createdAtUnix: Date.UTC(2024, 5, 1) / 1000 },
        ],
        "page-3",
      ),
    ];
    const progress: string[] = [];

    const result = await loadYearReview({
      year: 2026,
      blogId: 42,
      blogName: "MyBlog",
      listActivity: async (request) => {
        requested.push(request);
        return pages[requested.length - 1];
      },
      tagAffinity: async () => EMPTY_AFFINITY,
      onProgress: (event) => progress.push(event.phase),
    });

    expect(result.review.total).toBe(YEAR_REVIEW_PAGE_SIZE);
    expect(result.review.topTags[0].tag).toBe("late");
    expect(result.review.topTags[0].count).toBe(YEAR_REVIEW_PAGE_SIZE - 1);
    expect(result.truncated).toBe(false);
    expect(requested).toHaveLength(2);
    expect(requested[0].activity_kinds).toEqual([
      "post",
      "reblog",
      "like",
      "comment",
    ]);
    expect(requested[0].sort_field).toBe(1);
    expect(requested[0].order).toBe(2);
    expect(requested[1].page).toMatchObject({
      page_size: YEAR_REVIEW_PAGE_SIZE,
      page_token: "page-2",
    });
    expect(progress).toContain("posts");
    expect(progress.at(-1)).toBe("taste");
  });

  it("stops when a page is short even if the server sends a token", async () => {
    let calls = 0;
    const result = await loadYearReview({
      year: 2026,
      blogId: 1,
      blogName: "MyBlog",
      listActivity: async () => {
        calls += 1;
        return timelinePage(
          [
            { id: 1, createdAtUnix: unix(5, 1) },
            { id: 2, createdAtUnix: unix(4, 1) },
          ],
          "endless-token",
        );
      },
      tagAffinity: async () => EMPTY_AFFINITY,
    });
    expect(calls).toBe(1);
    expect(result.review.total).toBe(2);
    expect(result.truncated).toBe(false);
  });

  it("stops when the server repeats the same page", async () => {
    let calls = 0;
    const samePage = fullPage(1, unix(5, 1), "same-token");
    const result = await loadYearReview({
      year: 2026,
      blogId: 1,
      blogName: "MyBlog",
      listActivity: async () => {
        calls += 1;
        return samePage;
      },
      tagAffinity: async () => EMPTY_AFFINITY,
    });
    expect(calls).toBe(2);
    expect(result.review.total).toBe(YEAR_REVIEW_PAGE_SIZE);
  });

  it("marks a long feed as truncated after the page cap", async () => {
    let calls = 0;
    const result = await loadYearReview({
      year: 2026,
      blogId: 1,
      blogName: "MyBlog",
      listActivity: async () => {
        calls += 1;
        return fullPage(
          calls * YEAR_REVIEW_PAGE_SIZE,
          unix(11, 1),
          `page-${calls + 1}`,
        );
      },
      tagAffinity: async () => EMPTY_AFFINITY,
    });
    expect(calls).toBe(YEAR_REVIEW_MAX_PAGES);
    expect(result.truncated).toBe(true);
    expect(result.review.total).toBe(
      YEAR_REVIEW_MAX_PAGES * YEAR_REVIEW_PAGE_SIZE,
    );
  });

  it("keeps the recap when tag affinity fails", async () => {
    const progress: string[] = [];
    const result = await loadYearReview({
      year: 2026,
      blogId: 1,
      blogName: "MyBlog",
      listActivity: async () =>
        timelinePage([{ id: 1, createdAtUnix: unix(2, 1) }]),
      tagAffinity: async () => {
        throw new Error("affinity failed");
      },
      onProgress: (event) => progress.push(event.phase),
    });
    expect(result.review.total).toBe(1);
    expect(result.review.taste).toBeNull();
    expect(progress.at(-1)).toBe("taste");
  });

  it("passes affinity results to the review", async () => {
    const result = await loadYearReview({
      year: 2026,
      blogId: 1,
      blogName: "MyBlog",
      listActivity: async () =>
        timelinePage([{ id: 1, createdAtUnix: unix(2, 1) }]),
      tagAffinity: async () => ({
        tagAffinity: {
          all: { likes: [{ tag: "warm", count: 4 }] },
        },
      }),
    });
    expect(result.review.taste?.likes[0]).toEqual({
      tag: "warm",
      count: 4,
      rank: 1,
    });
  });

  it("throws API errors and respects aborts", async () => {
    await expect(
      loadYearReview({
        year: 2026,
        blogId: 1,
        blogName: "MyBlog",
        listActivity: async () => ({ error: "blog not found" }),
      }),
    ).rejects.toThrow("blog not found");

    const controller = new AbortController();
    controller.abort();
    await expect(
      loadYearReview({
        year: 2026,
        blogId: 1,
        blogName: "MyBlog",
        signal: controller.signal,
        listActivity: async () => timelinePage([]),
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});
