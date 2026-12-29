import { describe, expect, it } from "vitest";
import { PostType, PostVariant, type Post, type TagAffinityResponse } from "./api";
import {
  buildYearReview,
  postTypePlural,
  postTypeSingular,
} from "./yearReview";

const Y = 2026;

function unix(month: number, day: number, hour = 12): number {
  return Date.UTC(Y, month, day, hour, 0, 0) / 1000;
}

function post(overrides: Partial<Post> & { id: number }): Post {
  return {
    blogName: "MyBlog",
    type: PostType.Image,
    createdAtUnix: unix(0, 1),
    variant: PostVariant.Original,
    tags: [],
    likesCount: 0,
    reblogsCount: 0,
    commentsCount: 0,
    ...overrides,
  };
}

describe("post type labels", () => {
  it("names known types and falls back for unknown ones", () => {
    expect(postTypeSingular(PostType.Image)).toBe("Picture");
    expect(postTypePlural(PostType.Image)).toBe("Pictures");
    expect(postTypeSingular(PostType.Video)).toBe("Video");
    expect(postTypePlural(PostType.Chat)).toBe("Chats");
    expect(postTypeSingular(999)).toBe("Post");
    expect(postTypePlural(999)).toBe("Other");
  });
});

describe("buildYearReview", () => {
  const posts: Post[] = [
    post({
      id: 1,
      type: PostType.Image,
      createdAtUnix: unix(0, 10, 14), // January, Wednesday
      tags: ["Alpha", "beta", "alpha"],
      likesCount: 50,
      reblogsCount: 4,
      commentsCount: 2,
    }),
    post({
      id: 2,
      type: PostType.Video,
      createdAtUnix: unix(1, 10, 14), // February
      variant: PostVariant.Reblog,
      originBlogName: "OtherBlog",
      blogName: "OtherBlog",
      tags: ["beta", "solo"],
      likesCount: 20,
      reblogsCount: 10,
      commentsCount: 1,
    }),
    post({
      id: 3,
      type: PostType.Text,
      createdAtUnix: unix(6, 4, 9), // July
      tags: ["gamma"],
      likesCount: 0,
      reblogsCount: 0,
      commentsCount: 5,
    }),
    post({
      id: 4,
      type: PostType.Link,
      createdAtUnix: unix(7, 5, 9), // August
      variant: PostVariant.Reblog,
      originBlogName: "OtherBlog",
      tags: ["gamma"],
      likesCount: 5,
      reblogsCount: 1,
      commentsCount: 0,
    }),
    post({
      id: 5,
      type: PostType.Quote,
      createdAtUnix: unix(11, 20, 18), // December
      tags: ["gamma", "delta"],
      likesCount: 10,
      reblogsCount: 2,
      commentsCount: 0,
    }),
    post({
      id: 6,
      type: undefined,
      createdAtUnix: unix(11, 20, 18),
      variant: PostVariant.Reblog,
      originBlogName: "MyBlog",
      tags: [],
    }),
    // Another year, ignored.
    post({ id: 99, createdAtUnix: Date.UTC(2025, 5, 1) / 1000 }),
    post({ id: 100, createdAtUnix: Date.UTC(2027, 0, 1) / 1000 }),
  ];

  const affinity: TagAffinityResponse = {
    tagAffinity: {
      all: {
        likes: [
          { tag: "Warm", count: 4 },
          { tag: "cold", count: 2 },
          { tag: "warm", count: 1 },
        ],
        reblogs: [{ tag: "reblogged", count: 3 }, { tag: "", count: 9 }],
      },
    },
  };

  it("filters to the year and splits originals from reblogs", () => {
    const review = buildYearReview({
      year: Y,
      blogName: "MyBlog",
      posts,
    });
    expect(review.total).toBe(6);
    expect(review.originals).toBe(3);
    expect(review.reblogs).toBe(3);
    expect(review.originalPercent).toBe(50);
    expect(review.reblogPercent).toBe(50);
    expect(review.totals).toEqual({ likes: 85, reblogs: 17, comments: 8 });
  });

  it("counts months and finds the busiest one", () => {
    const review = buildYearReview({
      year: Y,
      blogName: "MyBlog",
      posts,
    });
    expect(review.monthly).toHaveLength(12);
    expect(review.monthly[0].count).toBe(1);
    expect(review.monthly[1].count).toBe(1);
    expect(review.monthly[6].count).toBe(1);
    expect(review.monthly[7].count).toBe(1);
    expect(review.monthly[11].count).toBe(2);
    expect(review.bestMonth).toEqual({ month: 11, count: 2 });
  });

  it("normalizes, dedupes, and ranks tags", () => {
    const review = buildYearReview({
      year: Y,
      blogName: "MyBlog",
      posts,
    });
    expect(review.topTags.slice(0, 4)).toEqual([
      { tag: "gamma", count: 3, rank: 1 },
      { tag: "beta", count: 2, rank: 2 },
      { tag: "alpha", count: 1, rank: 3 },
      { tag: "delta", count: 1, rank: 4 },
    ]);
  });

  it("compares the two halves of the year", () => {
    const review = buildYearReview({
      year: Y,
      blogName: "MyBlog",
      posts,
    });
    expect(review.tagMoves).toEqual([
      {
        tag: "beta",
        firstRank: 1,
        firstCount: 2,
        secondCount: 0,
        secondRank: null,
        change: null,
      },
      {
        tag: "alpha",
        firstRank: 2,
        firstCount: 1,
        secondCount: 0,
        secondRank: null,
        change: null,
      },
      {
        tag: "solo",
        firstRank: 3,
        firstCount: 1,
        secondCount: 0,
        secondRank: null,
        change: null,
      },
    ]);
    expect(review.trends).toEqual([
      {
        tag: "gamma",
        firstHalf: 0,
        secondHalf: 3,
        ratio: null,
        isNew: true,
      },
    ]);
  });

  it("finds tags that grow and ratios", () => {
    const review = buildYearReview({
      year: Y,
      blogName: "MyBlog",
      posts: [
        post({ id: 1, createdAtUnix: unix(0, 1), tags: ["staying", "growing"] }),
        post({ id: 2, createdAtUnix: unix(1, 1), tags: ["staying", "growing"] }),
        post({ id: 3, createdAtUnix: unix(6, 1), tags: ["staying", "growing"] }),
        post({ id: 4, createdAtUnix: unix(7, 1), tags: ["growing"] }),
        post({ id: 5, createdAtUnix: unix(8, 1), tags: ["growing"] }),
        post({ id: 6, createdAtUnix: unix(9, 1), tags: ["growing"] }),
        post({ id: 7, createdAtUnix: unix(10, 1), tags: ["shy"] }),
      ],
    });
    // growing: 3 first, 4 second -> ratio 4/3, included; staying: 3 and 1 -> excluded.
    expect(review.trends).toEqual([
      {
        tag: "growing",
        firstHalf: 2,
        secondHalf: 4,
        ratio: 2,
        isNew: false,
      },
    ]);
  });

  it("caps trends at eight and treats low second-half ranks as out of the top", () => {
    const review = buildYearReview({
      year: Y,
      blogName: "MyBlog",
      posts: [
        post({ id: 1, createdAtUnix: unix(0, 1), tags: ["lead"] }),
        ...Array.from({ length: 9 }, (_, index) =>
          [0, 1].map((copy) =>
            post({
              id: 10 + index * 2 + copy,
              createdAtUnix: unix(7, 1 + index),
              tags: [`new${index}`],
            }),
          ),
        ).flat(),
        post({ id: 99, createdAtUnix: unix(11, 1), tags: ["lead"] }),
      ],
    });
    expect(review.trends).toHaveLength(8);
    expect(review.tagMoves[0]).toMatchObject({
      tag: "lead",
      secondRank: 10,
      change: null,
    });
  });

  it("lists tags that go together", () => {
    const review = buildYearReview({
      year: Y,
      blogName: "MyBlog",
      posts: [
        post({ id: 1, tags: ["a", "b", "c"] }),
        post({ id: 2, tags: ["a", "b"] }),
        post({ id: 3, tags: ["a", "c"] }),
      ],
    });
    expect(review.cooccurrence).toEqual([
      { tag: "a", related: ["b", "c"] },
      { tag: "b", related: ["a", "c"] },
      { tag: "c", related: ["a", "b"] },
    ]);
  });

  it("breaks down post types with percentages", () => {
    const review = buildYearReview({
      year: Y,
      blogName: "MyBlog",
      posts,
    });
    expect(review.postTypes).toEqual([
      { type: PostType.Image, label: "Pictures", count: 1, percent: 16.7 },
      { type: PostType.Video, label: "Videos", count: 1, percent: 16.7 },
      { type: PostType.Text, label: "Text", count: 1, percent: 16.7 },
      { type: PostType.Link, label: "Links", count: 1, percent: 16.7 },
      { type: PostType.Quote, label: "Quotes", count: 1, percent: 16.7 },
      { type: 0, label: "Other", count: 1, percent: 16.7 },
    ]);
  });

  it("builds a UTC heatmap and finds the busiest times", () => {
    const review = buildYearReview({
      year: Y,
      blogName: "MyBlog",
      posts: [
        post({ id: 1, createdAtUnix: unix(0, 5, 14) }), // Monday
        post({ id: 2, createdAtUnix: unix(0, 5, 14) }), // Monday
        post({ id: 3, createdAtUnix: unix(0, 11, 9) }), // Sunday
      ],
    });
    expect(review.activity.rows).toHaveLength(7);
    expect(review.activity.rows[0][14].count).toBe(2);
    expect(review.activity.rows[6][9].count).toBe(1);
    expect(review.activity.max).toBe(2);
    expect(review.activity.busiestHour).toEqual({
      weekday: 0,
      hour: 14,
      count: 2,
    });
    expect(review.activity.busiestWeekday).toEqual({ weekday: 0, count: 2 });
    expect(review.busiestDay).toEqual({
      date: "2026-01-05",
      day: 5,
      month: 0,
      weekday: 0,
      count: 2,
    });
    expect(review.topDays).toHaveLength(2);
  });

  it("ranks posts by engagement", () => {
    const review = buildYearReview({
      year: Y,
      blogName: "MyBlog",
      posts,
    });
    expect(review.mostLikedPost?.id).toBe(1);
    expect(review.mostRebloggedPost?.id).toBe(2);
    expect(review.mostCommentedPost?.id).toBe(3);
    expect(review.topPosts.map((item) => item.id)).toEqual([1, 2, 5, 4]);
    expect(review.topRebloggedBlogs).toEqual([
      { blogName: "OtherBlog", count: 2 },
    ]);
  });

  it("leaves empty top posts null when nothing was liked", () => {
    const review = buildYearReview({
      year: Y,
      blogName: "MyBlog",
      posts: [post({ id: 1 })],
    });
    expect(review.mostLikedPost).toBeNull();
    expect(review.mostRebloggedPost).toBeNull();
    expect(review.mostCommentedPost).toBeNull();
    expect(review.topPosts).toEqual([]);
    expect(review.originalPercent).toBe(100);
    expect(review.reblogPercent).toBe(0);
  });

  it("builds taste from tag affinity", () => {
    const review = buildYearReview({
      year: Y,
      blogName: "MyBlog",
      posts,
      affinity,
    });
    expect(review.taste).toEqual({
      likes: [
        { tag: "warm", count: 5, rank: 1 },
        { tag: "cold", count: 2, rank: 2 },
      ],
      reblogs: [{ tag: "reblogged", count: 3, rank: 1 }],
    });
  });

  it("handles an empty year", () => {
    const review = buildYearReview({ year: Y, blogName: "MyBlog", posts: [] });
    expect(review.total).toBe(0);
    expect(review.originalPercent).toBe(0);
    expect(review.bestMonth).toBeNull();
    expect(review.topTags).toEqual([]);
    expect(review.tagMoves).toEqual([]);
    expect(review.trends).toEqual([]);
    expect(review.cooccurrence).toEqual([]);
    expect(review.postTypes).toEqual([]);
    expect(review.activity.busiestHour).toBeNull();
    expect(review.activity.busiestWeekday).toBeNull();
    expect(review.busiestDay).toBeNull();
    expect(review.taste).toBeNull();
  });
});
