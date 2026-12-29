import {
  PostType,
  PostVariant,
  type Post,
  type TagAffinityItem,
  type TagAffinityResponse,
} from "./api";

export const YEAR_REVIEW_YEAR = 2026;

export const YEAR_REVIEW_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export const YEAR_REVIEW_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Monday first. */
export const YEAR_REVIEW_WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export const YEAR_REVIEW_WEEKDAYS_SHORT = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
] as const;

export const POST_TYPE_LABELS: Record<
  number,
  { singular: string; plural: string }
> = {
  [PostType.Image]: { singular: "Picture", plural: "Pictures" },
  [PostType.Video]: { singular: "Video", plural: "Videos" },
  [PostType.Text]: { singular: "Text post", plural: "Text" },
  [PostType.Link]: { singular: "Link", plural: "Links" },
  [PostType.Chat]: { singular: "Chat", plural: "Chats" },
  [PostType.Quote]: { singular: "Quote", plural: "Quotes" },
  [PostType.Audio]: { singular: "Audio", plural: "Audio" },
  0: { singular: "Post", plural: "Other" },
};

export function postTypeSingular(type: number): string {
  return (POST_TYPE_LABELS[type] ?? POST_TYPE_LABELS[0]).singular;
}

export function postTypePlural(type: number): string {
  return (POST_TYPE_LABELS[type] ?? POST_TYPE_LABELS[0]).plural;
}

export interface RankedTag {
  tag: string;
  count: number;
  rank: number;
}

export interface TagMove {
  tag: string;
  firstRank: number;
  firstCount: number;
  secondCount: number;
  secondRank: number | null;
  /** Positive numbers climbed, negative numbers fell, null left the ranking. */
  change: number | null;
}

export interface TagTrend {
  tag: string;
  firstHalf: number;
  secondHalf: number;
  /** null when the tag first appeared in the second half. */
  ratio: number | null;
  isNew: boolean;
}

export interface CooccurrenceTopic {
  tag: string;
  related: string[];
}

export interface MonthCount {
  month: number;
  count: number;
}

export interface PostTypeShare {
  type: number;
  label: string;
  count: number;
  percent: number;
}

export interface HeatCell {
  weekday: number;
  hour: number;
  count: number;
}

export interface DayCount {
  date: string;
  day: number;
  month: number;
  weekday: number;
  count: number;
}

export interface YearReviewPost {
  id: number;
  blogName: string;
  type: number;
  createdAtUnix: number;
  variant: number;
  isReblog: boolean;
  likes: number;
  reblogs: number;
  comments: number;
  tags: string[];
  originBlogName?: string;
  title?: string;
}

export interface YearReview {
  year: number;
  blogName: string;
  total: number;
  originals: number;
  reblogs: number;
  originalPercent: number;
  reblogPercent: number;
  totals: {
    likes: number;
    reblogs: number;
    comments: number;
  };
  monthly: MonthCount[];
  bestMonth: MonthCount | null;
  topTags: RankedTag[];
  tagMoves: TagMove[];
  trends: TagTrend[];
  cooccurrence: CooccurrenceTopic[];
  postTypes: PostTypeShare[];
  activity: {
    rows: HeatCell[][];
    max: number;
    busiestHour: HeatCell | null;
    busiestWeekday: { weekday: number; count: number } | null;
  };
  busiestDay: DayCount | null;
  topDays: DayCount[];
  topPosts: YearReviewPost[];
  mostLikedPost: YearReviewPost | null;
  mostRebloggedPost: YearReviewPost | null;
  mostCommentedPost: YearReviewPost | null;
  topRebloggedBlogs: { blogName: string; count: number }[];
  taste: {
    likes: RankedTag[];
    reblogs: RankedTag[];
  } | null;
}

export interface BuildYearReviewOptions {
  year: number;
  blogName: string;
  posts: Post[];
  affinity?: TagAffinityResponse | null;
}

function countValue(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value;
  }
  return 0;
}

function normalizeTags(tags: string[] | undefined): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags ?? []) {
    if (typeof raw !== "string") continue;
    const tag = raw.trim().toLowerCase();
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    result.push(tag);
  }
  return result;
}

function utcParts(unix: number) {
  const date = new Date(unix * 1000);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth(),
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    weekday: (date.getUTCDay() + 6) % 7,
  };
}

function dayKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(
    2,
    "0",
  )}`;
}

function toReviewPost(post: Post, ownBlogName: string): YearReviewPost {
  const title =
    post.title?.trim() ||
    post.content?.title?.trim() ||
    undefined;
  return {
    id: post.id,
    blogName: post.blogName || ownBlogName,
    type: post.type ?? 0,
    createdAtUnix: post.createdAtUnix ?? 0,
    variant: post.variant ?? PostVariant.Original,
    isReblog: post.variant === PostVariant.Reblog,
    likes: countValue(post.likesCount),
    reblogs: countValue(post.reblogsCount),
    comments: countValue(post.commentsCount),
    tags: normalizeTags(post.tags),
    originBlogName: post.originBlogName,
    title,
  };
}

function countTags(posts: YearReviewPost[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const post of posts) {
    for (const tag of post.tags) {
      map.set(tag, (map.get(tag) ?? 0) + 1);
    }
  }
  return map;
}

function sortTagCounts(
  map: Map<string, number>,
): Array<{ tag: string; count: number }> {
  return [...map.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((left, right) => {
      if (right.count !== left.count) return right.count - left.count;
      return left.tag.localeCompare(right.tag);
    });
}

function topBy(
  posts: YearReviewPost[],
  key: "likes" | "reblogs" | "comments",
): YearReviewPost[] {
  return [...posts].sort((left, right) => {
    if (right[key] !== left[key]) return right[key] - left[key];
    if (right.likes !== left.likes) return right.likes - left.likes;
    if (right.reblogs !== left.reblogs) return right.reblogs - left.reblogs;
    if (right.comments !== left.comments) return right.comments - left.comments;
    if (right.createdAtUnix !== left.createdAtUnix) {
      return right.createdAtUnix - left.createdAtUnix;
    }
    return left.id - right.id;
  });
}

function rankedAffinity(
  items: TagAffinityItem[] | undefined,
  limit: number,
): RankedTag[] {
  const map = new Map<string, number>();
  for (const item of items ?? []) {
    if (!item || typeof item.tag !== "string") continue;
    const tag = item.tag.trim().toLowerCase();
    if (!tag) continue;
    const value = countValue(item.count);
    if (value <= 0) continue;
    map.set(tag, (map.get(tag) ?? 0) + value);
  }
  return sortTagCounts(map)
    .slice(0, limit)
    .map((item, index) => ({ ...item, rank: index + 1 }));
}

export function buildYearReview(options: BuildYearReviewOptions): YearReview {
  const { year, blogName } = options;
  const reviewPosts = options.posts
    .filter(
      (post) =>
        typeof post.createdAtUnix === "number" &&
        utcParts(post.createdAtUnix).year === year,
    )
    .map((post) => toReviewPost(post, blogName));

  const total = reviewPosts.length;
  const originals = reviewPosts.filter((post) => !post.isReblog).length;
  const reblogs = total - originals;
  const originalPercent = total > 0 ? Math.round((originals / total) * 100) : 0;
  const reblogPercent = total > 0 ? 100 - originalPercent : 0;

  const totals = { likes: 0, reblogs: 0, comments: 0 };
  for (const post of reviewPosts) {
    totals.likes += post.likes;
    totals.reblogs += post.reblogs;
    totals.comments += post.comments;
  }

  const monthlyCounts = new Array<number>(12).fill(0);
  const firstPosts: YearReviewPost[] = [];
  const secondPosts: YearReviewPost[] = [];
  for (const post of reviewPosts) {
    const parts = utcParts(post.createdAtUnix);
    monthlyCounts[parts.month] += 1;
    if (parts.month <= 5) firstPosts.push(post);
    else secondPosts.push(post);
  }
  const monthly: MonthCount[] = monthlyCounts.map((count, month) => ({
    month,
    count,
  }));
  let bestMonth: MonthCount | null = null;
  for (const item of monthly) {
    if (item.count <= 0) continue;
    if (!bestMonth || item.count > bestMonth.count) bestMonth = item;
  }

  const allTagCounts = countTags(reviewPosts);
  const rankedTags = sortTagCounts(allTagCounts);
  const topTags: RankedTag[] = rankedTags
    .slice(0, 20)
    .map((item, index) => ({ ...item, rank: index + 1 }));

  const firstTagCounts = countTags(firstPosts);
  const secondTagCounts = countTags(secondPosts);
  const firstRanked = sortTagCounts(firstTagCounts);
  const secondRanked = sortTagCounts(secondTagCounts);
  const secondRankMap = new Map<string, number>();
  secondRanked.forEach((item, index) => {
    secondRankMap.set(item.tag, index + 1);
  });
  const tagMoves: TagMove[] = firstRanked.slice(0, 8).map((item, index) => {
    const firstRank = index + 1;
    const secondRank = secondRankMap.get(item.tag) ?? null;
    return {
      tag: item.tag,
      firstRank,
      firstCount: item.count,
      secondCount: secondTagCounts.get(item.tag) ?? 0,
      secondRank,
      change:
        secondRank === null || secondRank > 8
          ? null
          : firstRank - secondRank,
    };
  });

  const trends: TagTrend[] = [];
  for (const [tag, secondHalf] of secondTagCounts.entries()) {
    if (secondHalf < 2) continue;
    const firstHalf = firstTagCounts.get(tag) ?? 0;
    if (firstHalf > 0 && secondHalf <= firstHalf) continue;
    trends.push({
      tag,
      firstHalf,
      secondHalf,
      ratio: firstHalf === 0 ? null : secondHalf / firstHalf,
      isNew: firstHalf === 0,
    });
  }
  trends.sort((left, right) => {
    if (left.isNew !== right.isNew) return left.isNew ? -1 : 1;
    if (left.isNew) {
      return right.secondHalf - left.secondHalf || left.tag.localeCompare(right.tag);
    }
    const leftRatio = left.ratio ?? 0;
    const rightRatio = right.ratio ?? 0;
    if (rightRatio !== leftRatio) return rightRatio - leftRatio;
    if (right.secondHalf !== left.secondHalf) {
      return right.secondHalf - left.secondHalf;
    }
    return left.tag.localeCompare(right.tag);
  });
  trends.splice(8);

  const pairCounts = new Map<string, Map<string, number>>();
  for (const post of reviewPosts) {
    const tags = post.tags;
    for (let first = 0; first < tags.length; first += 1) {
      for (let second = first + 1; second < tags.length; second += 1) {
        const a = tags[first];
        const b = tags[second];
        const aMap = pairCounts.get(a) ?? new Map<string, number>();
        aMap.set(b, (aMap.get(b) ?? 0) + 1);
        pairCounts.set(a, aMap);
        const bMap = pairCounts.get(b) ?? new Map<string, number>();
        bMap.set(a, (bMap.get(a) ?? 0) + 1);
        pairCounts.set(b, bMap);
      }
    }
  }
  const cooccurrence: CooccurrenceTopic[] = [];
  for (const item of rankedTags) {
    if (cooccurrence.length >= 4) break;
    const relatedMap = pairCounts.get(item.tag);
    if (!relatedMap || relatedMap.size === 0) continue;
    const related = [...relatedMap.entries()]
      .sort((left, right) => {
        if (right[1] !== left[1]) return right[1] - left[1];
        return left[0].localeCompare(right[0]);
      })
      .slice(0, 6)
      .map(([tag]) => tag);
    cooccurrence.push({ tag: item.tag, related });
  }

  const typeOrder = [
    PostType.Image,
    PostType.Video,
    PostType.Text,
    PostType.Link,
    PostType.Chat,
    PostType.Quote,
    PostType.Audio,
    0,
  ];
  const knownTypes = new Set<number>([
    PostType.Text,
    PostType.Image,
    PostType.Video,
    PostType.Audio,
    PostType.Link,
    PostType.Chat,
    PostType.Quote,
  ]);
  const typeCounts = new Map<number, number>();
  for (const post of reviewPosts) {
    const type = knownTypes.has(post.type) ? post.type : 0;
    typeCounts.set(type, (typeCounts.get(type) ?? 0) + 1);
  }
  const postTypes: PostTypeShare[] = [];
  for (const type of typeOrder) {
    const count = typeCounts.get(type) ?? 0;
    if (count <= 0) continue;
    postTypes.push({
      type,
      label: postTypePlural(type),
      count,
      percent: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
    });
  }

  const heatCounts = Array.from({ length: 7 }, () =>
    new Array<number>(24).fill(0),
  );
  for (const post of reviewPosts) {
    const parts = utcParts(post.createdAtUnix);
    heatCounts[parts.weekday][parts.hour] += 1;
  }
  const rows: HeatCell[][] = [];
  let maxHeat = 0;
  let busiestHour: HeatCell | null = null;
  const weekdayTotals = new Array<number>(7).fill(0);
  for (let weekday = 0; weekday < 7; weekday += 1) {
    const row: HeatCell[] = [];
    for (let hour = 0; hour < 24; hour += 1) {
      const value = heatCounts[weekday][hour];
      const cell = { weekday, hour, count: value };
      row.push(cell);
      weekdayTotals[weekday] += value;
      if (value > maxHeat) {
        maxHeat = value;
        busiestHour = cell;
      }
    }
    rows.push(row);
  }
  let busiestWeekday: { weekday: number; count: number } | null = null;
  for (let weekday = 0; weekday < 7; weekday += 1) {
    const value = weekdayTotals[weekday];
    if (value <= 0) continue;
    if (!busiestWeekday || value > busiestWeekday.count) {
      busiestWeekday = { weekday, count: value };
    }
  }

  const dayMap = new Map<string, DayCount>();
  for (const post of reviewPosts) {
    const parts = utcParts(post.createdAtUnix);
    const key = dayKey(parts.year, parts.month, parts.day);
    const existing = dayMap.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      dayMap.set(key, {
        date: key,
        day: parts.day,
        month: parts.month,
        weekday: parts.weekday,
        count: 1,
      });
    }
  }
  const days = [...dayMap.values()].sort((left, right) => {
    if (right.count !== left.count) return right.count - left.count;
    return left.date.localeCompare(right.date);
  });
  const busiestDay = days.length > 0 ? days[0] : null;
  const topDays = days.slice(0, 3);

  const byLikes = topBy(reviewPosts, "likes");
  const byReblogs = topBy(reviewPosts, "reblogs");
  const byComments = topBy(reviewPosts, "comments");
  const topPosts = byLikes
    .filter((post) => post.likes > 0)
    .slice(0, 10);
  const mostLikedPost = byLikes[0]?.likes > 0 ? byLikes[0] : null;
  const mostRebloggedPost =
    byReblogs[0]?.reblogs > 0 ? byReblogs[0] : null;
  const mostCommentedPost =
    byComments[0]?.comments > 0 ? byComments[0] : null;

  const rebloggedBlogCounts = new Map<string, number>();
  for (const post of reviewPosts) {
    if (!post.isReblog) continue;
    const candidate =
      post.originBlogName?.trim() || post.blogName.trim();
    if (!candidate) continue;
    if (candidate.toLowerCase() === blogName.toLowerCase()) continue;
    rebloggedBlogCounts.set(
      candidate,
      (rebloggedBlogCounts.get(candidate) ?? 0) + 1,
    );
  }
  const topRebloggedBlogs = [...rebloggedBlogCounts.entries()]
    .map(([name, count]) => ({ blogName: name, count }))
    .sort((left, right) => {
      if (right.count !== left.count) return right.count - left.count;
      return left.blogName.localeCompare(right.blogName);
    })
    .slice(0, 10);

  const affinity = options.affinity?.tagAffinity?.all;
  const likes = rankedAffinity(affinity?.likes, 12);
  const reblogsTaste = rankedAffinity(affinity?.reblogs, 12);
  const taste =
    likes.length > 0 || reblogsTaste.length > 0
      ? { likes, reblogs: reblogsTaste }
      : null;

  return {
    year,
    blogName,
    total,
    originals,
    reblogs,
    originalPercent,
    reblogPercent,
    totals,
    monthly,
    bestMonth,
    topTags,
    tagMoves,
    trends,
    cooccurrence,
    postTypes,
    activity: {
      rows,
      max: maxHeat,
      busiestHour,
      busiestWeekday,
    },
    busiestDay,
    topDays,
    topPosts,
    mostLikedPost,
    mostRebloggedPost,
    mostCommentedPost,
    topRebloggedBlogs,
    taste,
  };
}
