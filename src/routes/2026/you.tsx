import {
  createEffect,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";
import { A } from "@solidjs/router";
import { Meta, Title } from "@solidjs/meta";
import {
  ArrowDown,
  ArrowUp,
  Loader2,
  Minus,
} from "lucide-solid";
import { useAuth } from "~/lib/useAuth";
import { FeedErrorNotice } from "~/components/FeedErrorNotice";
import {
  readCachedYearReview,
  loadYearReview,
  writeCachedYearReview,
  type YearReviewLoad,
  type YearReviewProgress,
} from "~/lib/yearReviewFetch";
import {
  postTypeSingular,
  YEAR_REVIEW_MONTHS,
  YEAR_REVIEW_WEEKDAYS,
  type DayCount,
  type TagMove,
  type TagTrend,
  type YearReview,
  type YearReviewPost,
} from "~/lib/yearReview";
import {
  formatNumber,
  formatPercent,
  pluralize,
} from "~/lib/format";
import { tagSearchHref } from "~/lib/tagLinks";
import {
  YearPage,
  YearSection,
} from "~/components/year/YearPage";
import { ConcentricRings } from "~/components/year/ConcentricRings";
import { ActivityHeatmap } from "~/components/year/ActivityHeatmap";
import { MonthlyBars } from "~/components/year/MonthlyBars";

const YEAR = 2026;
const TYPE_COLORS = [
  "#9ccaf0",
  "#58a6ff",
  "#afd4ee",
  "#4a8fc5",
  "#d7ebfb",
  "#7bb1de",
  "#3a7cb3",
  "#cfe4f7",
];

type LoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; load: YearReviewLoad; fromCache: boolean }
  | { status: "error"; message: string };

function dateParts(unix: number) {
  const date = new Date(unix * 1000);
  return {
    day: date.getUTCDate(),
    month: date.getUTCMonth(),
  };
}

function postDateLabel(post: YearReviewPost): string {
  const parts = dateParts(post.createdAtUnix);
  const kind = post.isReblog ? "Reblog" : postTypeSingular(post.type);
  return `${kind} from ${parts.day} ${YEAR_REVIEW_MONTHS[parts.month]}`;
}

function postHref(post: YearReviewPost): string {
  return `/${encodeURIComponent(post.blogName)}/post/${post.id}`;
}

function dayLabel(day: DayCount): string {
  return `${YEAR_REVIEW_WEEKDAYS[day.weekday]} ${day.day} ${
    YEAR_REVIEW_MONTHS[day.month]
  }`;
}

function heatRows(review: YearReview) {
  return review.activity.rows.map((row, weekday) => ({
    weekday,
    hours: row.map((cell) => cell.count),
  }));
}

function maxTrendValue(trends: TagTrend[]): number {
  let max = 1;
  for (const trend of trends) {
    const value = trend.ratio ?? 1;
    if (value > max) max = value;
  }
  return max;
}

function trendWidth(trend: TagTrend, max: number): number {
  if (trend.isNew || trend.ratio === null) return 100;
  return Math.max(4, Math.round((trend.ratio / max) * 100));
}

function trendLabel(trend: TagTrend): string {
  if (trend.isNew || trend.ratio === null) return "new this half";
  const rounded = Math.round(trend.ratio * 10) / 10;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return `${text} times`;
}

function moveLabel(move: TagMove): string {
  if (move.secondRank === null) return "not used later";
  if (move.secondRank > 8) return "below top 8";
  const change = move.change ?? 0;
  const amount = Math.abs(change);
  if (change > 0) return `up ${amount} to #${move.secondRank}`;
  if (change < 0) return `down ${amount} to #${move.secondRank}`;
  return `still #${move.secondRank}`;
}

function moveIconChange(move: TagMove): number | null {
  if (move.secondRank === null) return null;
  if (move.secondRank > 8) return -1;
  return move.change;
}

function formatBuiltAt(ms: number): string {
  const date = new Date(ms);
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  return `${date.getUTCDate()} ${
    YEAR_REVIEW_MONTHS[date.getUTCMonth()]
  } ${date.getUTCFullYear()} at ${hours}:${minutes} UTC`;
}

function totalLabel(total: number): string {
  if (total === 1) return "1 post or reblog";
  return `${formatNumber(total)} posts and reblogs`;
}

interface HighlightItem {
  value: string;
  label: string;
  note: string;
  href: string;
}

function buildHighlights(review: YearReview): HighlightItem[] {
  const items: HighlightItem[] = [];
  if (review.mostLikedPost) {
    const post = review.mostLikedPost;
    items.push({
      value: formatNumber(post.likes),
      label: "likes on your most liked post",
      note: postDateLabel(post),
      href: postHref(post),
    });
  }
  if (review.mostRebloggedPost) {
    const post = review.mostRebloggedPost;
    items.push({
      value: formatNumber(post.reblogs),
      label: "reblogs on your most reblogged post",
      note: postDateLabel(post),
      href: postHref(post),
    });
  }
  if (review.mostCommentedPost) {
    const post = review.mostCommentedPost;
    items.push({
      value: formatNumber(post.comments),
      label: "comments on your most talked about post",
      note: postDateLabel(post),
      href: postHref(post),
    });
  }
  return items;
}

function monthBars(review: YearReview) {
  return review.monthly.map((month) => ({
    month: month.month,
    value: month.count,
  }));
}

function currentPartialMonth(): number | null {
  const now = new Date();
  if (now.getUTCFullYear() !== YEAR) return null;
  return now.getUTCMonth();
}

function MoveIcon(props: { change: number | null }) {
  return (
    <Show
      when={props.change !== null && props.change > 0}
      fallback={
        <Show
          when={props.change !== null && props.change < 0}
          fallback={<Minus class="year-move-icon" />}
        >
          <ArrowDown class="year-move-icon" />
        </Show>
      }
    >
      <ArrowUp class="year-move-icon" />
    </Show>
  );
}

function LoadingRecap(props: {
  progress: YearReviewProgress | null;
  blogName?: string;
}) {
  const pages = () => props.progress?.pages ?? 0;
  const found = () => props.progress?.postsFound ?? 0;
  return (
    <YearPage>
      <Title>Your 2026 on BDSMLR</Title>
      <Meta name="robots" content="noindex" />
      <YearSection tone="hero">
        <p class="year-kicker">Your year on BDSMLR</p>
        <h1 class="year-display">Your 2026</h1>
        <p class="year-lead">
          Reading your posts and reblogs from{" "}
          {props.blogName ? `@${props.blogName}` : "your blog"}.
        </p>
        <p class="year-sub year-loading">
          <Loader2 class="size-4 animate-spin" />
          <Show
            when={pages() > 0}
            fallback="Starting on your blog's activity..."
          >
            Read {pluralize(pages(), "page")} so far and found{" "}
            {pluralize(found(), "post or reblog", "posts and reblogs")}.
          </Show>
        </p>
        <p class="year-sub">
          BDSMLR sends posts 50 at a time, so active blogs take a few seconds.
        </p>
      </YearSection>
    </YearPage>
  );
}

function ErrorRecap(props: { message: string; onRetry: () => void }) {
  return (
    <YearPage>
      <Title>Your 2026 on BDSMLR</Title>
      <Meta name="robots" content="noindex" />
      <YearSection tone="hero">
        <p class="year-kicker">Your year on BDSMLR</p>
        <h1 class="year-display">Your 2026</h1>
        <p class="year-lead">
          Your recap could not be built right now.
        </p>
      </YearSection>
      <YearSection tone="a">
        <div class="max-w-xl">
          <FeedErrorNotice
            message={props.message}
            onRetry={() => props.onRetry()}
          />
        </div>
      </YearSection>
    </YearPage>
  );
}

function SignedOutRecap() {
  return (
    <YearPage>
      <Title>Your 2026 on BDSMLR</Title>
      <Meta name="robots" content="noindex" />
      <YearSection tone="hero">
        <p class="year-kicker">Your year on BDSMLR</p>
        <h1 class="year-display">Your 2026</h1>
        <p class="year-lead">
          Your posts, tags, reblogs and posting rhythm from this year. Only
          you can see them.
        </p>
        <div class="year-actions">
          <A
            href="/login?next=%2F2026%2Fyou"
            class="year-button year-button-primary"
          >
            Sign in to see yours
          </A>
          <A href="/2026" class="year-button year-button-secondary">
            Better BDSMLR 2026
          </A>
        </div>
      </YearSection>
      <YearSection tone="light">
        <h2 class="year-title">What is in your recap?</h2>
        <div class="year-cols">
          <div>
            <h3 class="year-col-title">Top tags</h3>
            <p class="year-col-text">
              The tags you used most on your posts and reblogs this year.
            </p>
          </div>
          <div>
            <h3 class="year-col-title">The tags that moved</h3>
            <p class="year-col-text">
              Your top tags from the first half and where they ranked later.
            </p>
          </div>
          <div>
            <h3 class="year-col-title">Posting rhythm</h3>
            <p class="year-col-text">
              Your busiest month, weekday, day and hour in UTC.
            </p>
          </div>
          <div>
            <h3 class="year-col-title">Best of 2026</h3>
            <p class="year-col-text">
              Your most liked and reblogged posts, post types and the blogs
              you reblogged most.
            </p>
          </div>
        </div>
      </YearSection>
    </YearPage>
  );
}

function PersonalRecap(props: {
  load: YearReviewLoad;
  fromCache: boolean;
  onRefresh: () => void;
}) {
  const review = () => props.load.review;
  const blogName = () => review().blogName;
  const ready = () => review().total > 0;
  const hasTaste = () => {
    const taste = review().taste;
    return !!taste && (taste.likes.length > 0 || taste.reblogs.length > 0);
  };
  const heatMax = () => review().activity.max;
  const busiestHourTitle = () => {
    const busiest = review().activity.busiestHour;
    if (!busiest) return "When you posted";
    const hour = String(busiest.hour).padStart(2, "0");
    return `${
      YEAR_REVIEW_WEEKDAYS[busiest.weekday]
    } at ${hour}:00 UTC is your busiest hour`;
  };
  const monthlyTitle = () => {
    const best = review().bestMonth;
    if (!best) return "Your year by month";
    const partial = currentPartialMonth();
    const suffix = partial === best.month ? " so far" : "";
    return `${YEAR_REVIEW_MONTHS[best.month]} was your busiest month${suffix}`;
  };
  const highlights = () => buildHighlights(review());
  const trendMax = () => maxTrendValue(review().trends);

  return (
    <YearPage>
      <Title>Your 2026 on BDSMLR</Title>
      <Meta name="robots" content="noindex" />
      <Meta
        name="description"
        content="Your posts, tags and posting rhythm on BDSMLR in 2026. Only you can see it."
      />

      <YearSection tone="hero">
        <div class="year-hero">
          <div>
            <p class="year-kicker">Your year on BDSMLR</p>
            <h1 class="year-display">Your 2026</h1>
            <Show
              when={ready()}
              fallback={
                <>
                  <p class="year-lead">
                    You did not share a post or reblog on @{blogName()} in 2026.
                  </p>
                  <div class="year-actions">
                    <A href="/compose" class="year-button year-button-primary">
                      Write a post
                    </A>
                    <A
                      href={`/${encodeURIComponent(blogName())}`}
                      class="year-button year-button-secondary"
                    >
                      Open your blog
                    </A>
                  </div>
                </>
              }
            >
              <p class="year-lead">
                You shared {totalLabel(review().total)} on @{blogName()} in
                2026. {formatPercent(review().originalPercent / 100)} were
                brand new posts.
              </p>
              <p class="year-sub">
                {formatNumber(review().originals)}{" "}
                {review().originals === 1 ? "new post" : "new posts"} and{" "}
                {formatNumber(review().reblogs)}{" "}
                {review().reblogs === 1 ? "reblog" : "reblogs"}. Together they
                picked up {pluralize(review().totals.likes, "like")},{" "}
                {pluralize(review().totals.reblogs, "reblog")} and{" "}
                {pluralize(review().totals.comments, "comment")}.
              </p>
              <p class="year-key">
                <span class="year-key-item">
                  <i class="year-key-dot" style="--dot: #ffffff" />
                  New posts
                </span>
                <span class="year-key-item">
                  <i class="year-key-dot" style="--dot: #4a8fc5" />
                  Reblogs
                </span>
              </p>
            </Show>
          </div>
          <Show when={ready()}>
            <ConcentricRings
              percent={review().originalPercent / 100}
              centerText={formatPercent(review().originalPercent / 100)}
              ariaLabel={`${formatPercent(
                review().originalPercent / 100,
              )} new posts in the centre, ${formatPercent(
                review().reblogPercent / 100,
              )} reblogs around it`}
            />
          </Show>
        </div>
      </YearSection>

      <Show when={ready() && review().topTags.length > 0}>
        <YearSection tone="b" ariaLabelledBy="your-top-tags">
          <h2 id="your-top-tags" class="year-title">
            Your most used tags
          </h2>
          <p class="year-lead">
            The tags you put on your posts and reblogs in 2026.
          </p>
          <ol class="year-rank">
            <For each={review().topTags}>
              {(tag) => (
                <li>
                  <b>{tag.rank}</b>
                  <A
                    href={tagSearchHref(tag.tag, blogName())}
                    class="year-rank-tag"
                  >
                    {tag.tag}
                  </A>
                  <span class="year-rank-count">
                    {pluralize(tag.count, "post")}
                  </span>
                </li>
              )}
            </For>
          </ol>
        </YearSection>
      </Show>

      <Show when={ready() && review().tagMoves.length > 0}>
        <YearSection tone="light" ariaLabelledBy="tags-that-moved">
          <h2 id="tags-that-moved" class="year-title">
            The tags that moved
          </h2>
          <p class="year-lead">
            Your top 8 tags from January to June, and where they ranked from
            July until now.
          </p>
          <ul class="year-moves">
            <For each={review().tagMoves}>
              {(move) => (
                <li class="year-move">
                  <span class="year-move-rank">{move.firstRank}</span>
                  <A
                    href={tagSearchHref(move.tag, blogName())}
                    class="year-move-tag"
                  >
                    {move.tag}
                    <span class="year-rank-note">
                      {move.firstCount} in the first half, {move.secondCount} in
                      the second
                    </span>
                  </A>
                  <span
                    class="year-move-result"
                    classList={{
                      climb: move.change !== null && move.change > 0,
                    }}
                  >
                    <MoveIcon change={moveIconChange(move)} />
                    {moveLabel(move)}
                  </span>
                </li>
              )}
            </For>
          </ul>
        </YearSection>
      </Show>

      <Show when={ready() && (review().trends.length > 0 || review().cooccurrence.length > 0)}>
        <YearSection tone="c">
          <Show when={review().trends.length > 0}>
            <h2 class="year-title">Trends of the year</h2>
            <p class="year-lead">
              How much more often you used a tag in the second half of 2026.
            </p>
            <ul class="year-rise">
              <For each={review().trends}>
                {(trend) => (
                  <li>
                    <span class="year-rise-word">{trend.tag}</span>
                    <div class="year-rise-bar-wrap">
                      <div class="year-rise-track">
                        <i
                          class="year-rise-bar"
                          style={`width: ${trendWidth(
                            trend,
                            trendMax(),
                          )}%`}
                        />
                      </div>
                      <span class="year-rise-value">
                        {trendLabel(trend)}
                      </span>
                    </div>
                  </li>
                )}
              </For>
            </ul>
          </Show>
          <Show when={review().cooccurrence.length > 0}>
            <h3
              class="year-subtitle"
              classList={{
                "year-gap": review().trends.length > 0,
              }}
            >
              What goes together
            </h3>
            <p class="year-sub">
              The tags you used most often beside four of your biggest topics.
            </p>
            <div class="year-cols">
              <For each={review().cooccurrence}>
                {(topic) => (
                  <div>
                    <h4 class="year-col-title">{topic.tag}</h4>
                    <p class="year-col-text">
                      <For each={topic.related}>
                        {(tag, index) => (
                          <>
                            <Show when={index() > 0}>{", "}</Show>
                            <A href={tagSearchHref(tag, blogName())}>
                              {tag}
                            </A>
                          </>
                        )}
                      </For>
                    </p>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </YearSection>
      </Show>

      <Show when={ready()}>
        <YearSection tone="light" ariaLabelledBy="year-by-month">
          <h2 id="year-by-month" class="year-title">
            {monthlyTitle()}
          </h2>
          <p class="year-lead">
            How many posts and reblogs you shared each month.
          </p>
          <MonthlyBars
            months={monthBars(review())}
            bestMonth={review().bestMonth?.month ?? null}
            partialMonth={currentPartialMonth()}
            ariaLabel="Your posts and reblogs each month in 2026"
          />
          <p class="year-sub">
            <Show when={review().bestMonth}>
              {(best) => (
                <>
                  You shared {pluralize(best().count, "post")} in{" "}
                  {YEAR_REVIEW_MONTHS[best().month]}.
                </>
              )}
            </Show>
            <Show when={currentPartialMonth() !== null}>
              {" "}This month is not over yet.
            </Show>
          </p>
        </YearSection>
      </Show>

      <Show when={ready() && review().activity.busiestHour}>
        <YearSection tone="a" ariaLabelledBy="posting-rhythm">
          <h2 id="posting-rhythm" class="year-title">
            {busiestHourTitle()}
          </h2>
          <p class="year-lead">
            Your posts and reblogs through the week and day, in UTC. Bigger
            dots mean more.
          </p>
          <ActivityHeatmap
            rows={heatRows(review())}
            max={heatMax()}
            ariaLabel={`Your posts by weekday and hour; busiest ${busiestHourTitle()}`}
          />
          <Show when={review().busiestDay}>
            {(day) => (
              <p class="year-gap">
                <strong class="year-big">{dayLabel(day())}</strong>
                <span class="year-small">
                  Your busiest day, with{" "}
                  {pluralize(day().count, "post")}.
                </span>
              </p>
            )}
          </Show>
          <Show when={review().activity.busiestWeekday}>
            {(weekday) => (
              <p class="year-sub">
                {YEAR_REVIEW_WEEKDAYS[weekday().weekday]} was your most active
                weekday, with {pluralize(weekday().count, "post")}.
              </p>
            )}
          </Show>
          <Show when={review().topDays.length > 0}>
            <h3 class="year-subtitle year-gap">Your busiest days</h3>
            <div class="year-cols">
              <For each={review().topDays}>
                {(day) => (
                  <div>
                    <h4 class="year-col-title">{dayLabel(day)}</h4>
                    <p class="year-col-text">
                      {pluralize(day.count, "post")}
                    </p>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </YearSection>
      </Show>

      <Show when={ready()}>
        <YearSection tone="c" ariaLabelledBy="best-of-2026">
          <h2 id="best-of-2026" class="year-title">
            Best of 2026
          </h2>
          <p class="year-lead">
            Your most liked, reblogged and discussed posts of the year.
          </p>
          <Show when={highlights().length > 0}>
            <div class="year-best">
              <For each={highlights()}>
                {(item) => (
                  <div class="year-best-item">
                    <div class="year-best-value">{item.value}</div>
                    <div class="year-best-label">{item.label}</div>
                    <A href={item.href} class="year-best-link">
                      {item.note}
                    </A>
                  </div>
                )}
              </For>
            </div>
          </Show>
          <Show when={review().topPosts.length > 0}>
            <h3 class="year-subtitle year-gap">Top posts by likes</h3>
            <ol class="year-best-post-list">
              <For each={review().topPosts}>
                {(post, index) => (
                  <li>
                    <b>{index() + 1}</b>
                    <A href={postHref(post)} class="year-best-post-link">
                      {postDateLabel(post)}
                    </A>
                    <span class="year-best-post-count">
                      {pluralize(post.likes, "like")}
                    </span>
                  </li>
                )}
              </For>
            </ol>
          </Show>
          <Show when={review().postTypes.length > 0}>
            <h3 class="year-subtitle year-gap">What you posted</h3>
            <div
              class="year-type-bar"
              role="img"
              aria-label="Share of your posts by type"
            >
              <For each={review().postTypes}>
                {(share, index) => (
                  <i
                    class="year-type-seg"
                    style={`width: ${share.percent}%; background: ${
                      TYPE_COLORS[index() % TYPE_COLORS.length]
                    }`}
                    title={`${share.label}: ${share.percent}%`}
                  />
                )}
              </For>
            </div>
            <div class="year-type-legend">
              <For each={review().postTypes}>
                {(share) => (
                  <span>
                    <strong>{share.label}</strong> {share.percent}%
                  </span>
                )}
              </For>
            </div>
          </Show>
          <Show when={review().topRebloggedBlogs.length > 0}>
            <h3 class="year-subtitle year-gap">Blogs you reblogged most</h3>
            <ol class="year-rank">
              <For each={review().topRebloggedBlogs}>
                {(blog, index) => (
                  <li>
                    <b>{index() + 1}</b>
                    <A
                      href={`/${encodeURIComponent(blog.blogName)}`}
                      class="year-rank-tag"
                    >
                      {blog.blogName}
                    </A>
                    <span class="year-rank-count">
                      {pluralize(blog.count, "reblog")}
                    </span>
                  </li>
                )}
              </For>
            </ol>
          </Show>
        </YearSection>
      </Show>

      <Show when={hasTaste()}>
        <YearSection tone="b" ariaLabelledBy="your-taste">
          <h2 id="your-taste" class="year-title">
            Your taste, all time
          </h2>
          <p class="year-lead">
            Tags from the posts you liked and reblogged, across all your
            activity.
          </p>
          <p class="year-sub">
            This part is all time, not just 2026, because BDSMLR does not
            record when each like or reblog happened.
          </p>
          <div class="year-two year-gap">
            <div>
              <h3 class="year-subtitle">Tags you like</h3>
              <Show
                when={(review().taste?.likes.length ?? 0) > 0}
                fallback={
                  <p class="year-col-text">No liked tags recorded yet.</p>
                }
              >
                <div class="year-chips">
                  <For each={review().taste?.likes ?? []}>
                    {(tag) => (
                      <A href={tagSearchHref(tag.tag)} class="year-chip">
                        {tag.tag}
                        <b>{formatNumber(tag.count)}</b>
                      </A>
                    )}
                  </For>
                </div>
              </Show>
            </div>
            <div>
              <h3 class="year-subtitle">Tags you reblog</h3>
              <Show
                when={(review().taste?.reblogs.length ?? 0) > 0}
                fallback={
                  <p class="year-col-text">
                    No reblogged tags recorded yet.
                  </p>
                }
              >
                <div class="year-chips">
                  <For each={review().taste?.reblogs ?? []}>
                    {(tag) => (
                      <A href={tagSearchHref(tag.tag)} class="year-chip">
                        {tag.tag}
                        <b>{formatNumber(tag.count)}</b>
                      </A>
                    )}
                  </For>
                </div>
              </Show>
            </div>
          </div>
        </YearSection>
      </Show>

      <YearSection
        tone="footer"
        id="how-the-numbers-are-made"
        ariaLabelledBy="how-title"
      >
        <h2 id="how-title" class="year-title">
          How the numbers are made
        </h2>
        <ul class="year-notes">
          <li>
            These numbers come from the posts and reblogs on your active blog,
            @{blogName()}, with dates in 2026. They are read from BDSMLR when
            you open this page, then kept in this browser for a few hours.
          </li>
          <li>
            Likes, reblogs and comments on those posts are the totals BDSMLR
            reports now, not only from 2026.
          </li>
          <Show when={props.load.truncated}>
            <li>
              Your blog had more than {formatNumber(review().total)} posts and
              reblogs in 2026, so only the {formatNumber(review().total)} most
              recent ones were counted.
            </li>
          </Show>
          <li>
            Tags come from your own posts. The tags in Your taste come from
            your all-time likes and reblogs.
          </li>
          <li>
            Months, weekdays and hours use UTC. The current month is not over
            yet.
          </li>
          <li>
            Your recap is calculated in this browser. Only you can see it, and
            Better BDSMLR does not store it.
          </li>
        </ul>
        <p class="year-sub">
          {props.fromCache ? "Loaded from this browser's cache." : "Freshly built from BDSMLR."}{" "}
          Built on {formatBuiltAt(props.load.fetchedAt)}.
        </p>
        <div class="year-actions">
          <button
            type="button"
            class="year-button year-button-secondary"
            onClick={() => props.onRefresh()}
          >
            Refresh numbers
          </button>
          <A
            href={`/${encodeURIComponent(blogName())}`}
            class="year-button year-button-secondary"
          >
            Your blog
          </A>
          <A href="/liked" class="year-button year-button-secondary">
            Liked posts
          </A>
          <A href="/2026" class="year-button year-button-secondary">
            Better BDSMLR 2026
          </A>
        </div>
      </YearSection>
    </YearPage>
  );
}

export default function YourYear2026Page() {
  const { user, loading: authLoading, activeBlog } = useAuth();
  const [state, setState] = createSignal<LoadState>({ status: "idle" });
  const [progress, setProgress] = createSignal<YearReviewProgress | null>(
    null,
  );
  let controller: AbortController | null = null;
  let generation = 0;

  const start = (blogId: number, blogName: string, force: boolean) => {
    const run = ++generation;
    controller?.abort();
    controller = new AbortController();
    if (!force) {
      const cached = readCachedYearReview(blogId, YEAR);
      if (cached) {
        setProgress(null);
        setState({ status: "ready", load: cached, fromCache: true });
        return;
      }
    }
    setProgress(null);
    setState({ status: "loading" });
    const signal = controller.signal;
    loadYearReview({
      year: YEAR,
      blogId,
      blogName,
      signal,
      onProgress: (event) => {
        if (run === generation) setProgress(event);
      },
    })
      .then((load) => {
        if (run !== generation) return;
        writeCachedYearReview(blogId, YEAR, load);
        setProgress(null);
        setState({ status: "ready", load, fromCache: false });
      })
      .catch((err: unknown) => {
        if (run !== generation) return;
        if ((err as Error)?.name === "AbortError") return;
        setProgress(null);
        setState({
          status: "error",
          message:
            (err as Error)?.message || "Could not build your 2026 recap.",
        });
      });
  };

  createEffect(() => {
    if (typeof window === "undefined") return;
    if (authLoading()) return;
    const currentUser = user();
    const blog = activeBlog();
    if (!currentUser || !blog) {
      generation += 1;
      controller?.abort();
      controller = null;
      setProgress(null);
      setState({ status: "idle" });
      return;
    }
    start(blog.id, blog.name, false);
  });

  onCleanup(() => {
    generation += 1;
    controller?.abort();
  });

  const retry = () => {
    const blog = activeBlog();
    if (blog) start(blog.id, blog.name, true);
  };

  const ready = () => {
    const current = state();
    return current.status === "ready" ? current : null;
  };
  const errorState = () => {
    const current = state();
    return current.status === "error" ? current : null;
  };
  const loadingState = () => {
    if (authLoading() || !user() || !activeBlog()) return false;
    const status = state().status;
    return status === "loading" || status === "idle";
  };

  return (
    <>
      <Show when={authLoading()}>
        <LoadingRecap progress={null} />
      </Show>
      <Show when={!authLoading() && !user()}>
        <SignedOutRecap />
      </Show>
      <Show when={!authLoading() && user() && !activeBlog()}>
        <YearPage>
          <Title>Your 2026 on BDSMLR</Title>
          <Meta name="robots" content="noindex" />
          <YearSection tone="hero">
            <p class="year-kicker">Your year on BDSMLR</p>
            <h1 class="year-display">Your 2026</h1>
            <p class="year-lead">
              Choose a blog from the account menu to see its 2026 recap.
            </p>
          </YearSection>
        </YearPage>
      </Show>
      <Show when={loadingState()}>
        <LoadingRecap
          progress={progress()}
          blogName={activeBlog()?.name}
        />
      </Show>
      <Show when={errorState()} keyed>
        {(error) => (
          <ErrorRecap message={error.message} onRetry={retry} />
        )}
      </Show>
      <Show when={ready()} keyed>
        {(readyState) => (
          <PersonalRecap
            load={readyState.load}
            fromCache={readyState.fromCache}
            onRefresh={retry}
          />
        )}
      </Show>
    </>
  );
}
