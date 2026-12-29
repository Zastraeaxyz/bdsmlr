import { createSignal, For, onMount, Show } from "solid-js";
import { A } from "@solidjs/router";
import { Meta, Title } from "@solidjs/meta";
import { Loader2 } from "lucide-solid";
import { useAuth } from "~/lib/useAuth";
import type {
  SiteYearReview,
  SiteShareItem,
} from "~/lib/umamiYearReview";
import {
  formatCompact,
  formatNumber,
  formatPercent,
  formatVisitDuration,
  pluralize,
} from "~/lib/format";
import {
  YEAR_REVIEW_MONTHS,
  YEAR_REVIEW_WEEKDAYS,
  YEAR_REVIEW_YEAR,
} from "~/lib/yearReview";
import {
  YearPage,
  YearSection,
} from "~/components/year/YearPage";
import { ConcentricRings } from "~/components/year/ConcentricRings";
import { ActivityHeatmap } from "~/components/year/ActivityHeatmap";
import { MonthlyBars } from "~/components/year/MonthlyBars";

function formatLongDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getUTCDate()} ${
    YEAR_REVIEW_MONTHS[date.getUTCMonth()]
  } ${date.getUTCFullYear()}`;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  return `${formatLongDate(iso)} at ${hours}:${minutes} UTC`;
}

function shareLabel(share: number): string {
  return formatPercent(share, share > 0 && share < 0.1 ? 1 : 0);
}

function barWidth(count: number, max: number): number {
  if (max <= 0 || count <= 0) return 2;
  return Math.max(2, Math.round((count / max) * 100));
}

function maxCount(items: Array<{ count: number }>): number {
  let max = 0;
  for (const item of items) {
    if (item.count > max) max = item.count;
  }
  return max;
}

function systemsText(systems: SiteShareItem[]): string {
  return systems.map((system) => `${system.label} ${formatPercent(system.share)}`).join(", ");
}

function monthBars(site: SiteYearReview) {
  return site.monthly.map((month) => ({
    month: month.month,
    value: month.pageviews,
  }));
}

function hasTraffic(site: SiteYearReview): boolean {
  return site.monthly.some((month) => month.pageviews > 0);
}

function currentPartialMonth(): number | null {
  const now = new Date();
  if (now.getUTCFullYear() !== YEAR_REVIEW_YEAR) return null;
  return now.getUTCMonth();
}

function heroSub(site: SiteYearReview): string {
  const parts: string[] = [];
  if (site.trackingSince) {
    parts.push(
      `Umami started tracking on ${formatLongDate(site.trackingSince)}.`,
    );
  }
  if (site.totals.averageVisitSeconds > 0) {
    parts.push(
      `The average visit lasted ${formatVisitDuration(
        site.totals.averageVisitSeconds,
      )}.`,
    );
  }
  return parts.join(" ");
}

function busiestTitle(site: SiteYearReview): string {
  const busiest = site.activity.busiest;
  if (!busiest) return "When visitors came by";
  const hour = String(busiest.hour).padStart(2, "0");
  return `${
    YEAR_REVIEW_WEEKDAYS[busiest.weekday]
  } at ${hour}:00 UTC is the busiest hour`;
}

function trafficTitle(site: SiteYearReview): string {
  const best = site.bestMonth;
  if (!best) return "Traffic through the year";
  const partial = currentPartialMonth();
  const suffix = partial === best.month ? " so far" : "";
  return `${YEAR_REVIEW_MONTHS[best.month]} was the busiest month${suffix}`;
}

function eventLead(site: SiteYearReview): string {
  const totals = site.eventTotals;
  if (totals.total > 0) {
    const kinds =
      totals.unique > 0
        ? ` across ${pluralize(totals.unique, "event type")}`
        : "";
    return `${formatNumber(totals.total)} actions were recorded${kinds} this year.`;
  }
  return "The actions Umami recorded from visitors this year.";
}

function Hero(props: {
  site: SiteYearReview | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
}) {
  return (
    <YearSection tone="hero">
      <div class="year-hero">
        <div>
          <p class="year-kicker">Better BDSMLR</p>
          <h1 class="year-display">2026</h1>
          <Show
            when={props.site}
            keyed
            fallback={
              <Show
                when={props.loading}
                fallback={
                  <Show when={props.error}>
                    <p class="year-sub year-error">{props.error}</p>
                    <div class="year-actions">
                      <button
                        type="button"
                        class="year-button year-button-secondary"
                        onClick={() => props.onRetry()}
                      >
                        Try again
                      </button>
                    </div>
                  </Show>
                }
              >
                <p class="year-sub year-loading">
                  <Loader2 class="size-4 animate-spin" />
                  Reading this year's Umami numbers...
                </p>
              </Show>
            }
          >
            {(site) => (
              <>
                <Show
                  when={site.totals.pageviews > 0}
                  fallback={
                    <p class="year-lead">
                      Umami has not recorded any visits for Better BDSMLR in
                      2026 yet.
                    </p>
                  }
                >
                  <p class="year-lead">
                    {formatNumber(site.totals.pageviews)} pages were viewed on
                    Better BDSMLR this year, by{" "}
                    {formatNumber(site.totals.visitors)} visitors in{" "}
                    {formatNumber(site.totals.visits)} visits.
                  </p>
                  <p class="year-sub">{heroSub(site)}</p>
                  <Show when={site.devices.total > 0}>
                    <p class="year-key">
                      <span class="year-key-item">
                        <i
                          class="year-key-dot"
                          style="--dot: #ffffff"
                        />
                        Phone
                      </span>
                      <span class="year-key-item">
                        <i
                          class="year-key-dot"
                          style="--dot: #4a8fc5"
                        />
                        Computer or tablet
                      </span>
                    </p>
                  </Show>
                </Show>
              </>
            )}
          </Show>
        </div>
        <Show when={props.site} keyed>
          {(site) => (
            <Show
              when={site.devices.total > 0}
              fallback={<div class="year-rings" aria-hidden="true" />}
            >
              <ConcentricRings
                percent={site.devices.phoneShare}
                centerText={formatPercent(site.devices.phoneShare)}
                ariaLabel={`${formatPercent(
                  site.devices.phoneShare,
                )} of visitors used a phone`}
              />
            </Show>
          )}
        </Show>
      </div>
    </YearSection>
  );
}

function SiteSections(props: { site: SiteYearReview }) {
  return (
    <>
      <YearSection tone="b" ariaLabelledBy="what-visitors-did">
        <h2 id="what-visitors-did" class="year-title">
          What visitors did
        </h2>
        <p class="year-lead">{eventLead(props.site)}</p>
        <Show when={props.site.events.length > 0}>
          <ol class="year-rank">
            <For each={props.site.events}>
              {(event, index) => (
                <li>
                  <b>{index() + 1}</b>
                  <span class="year-rank-tag">{event.label}</span>
                  <span class="year-rank-count">
                    {formatNumber(event.count)}
                  </span>
                </li>
              )}
            </For>
          </ol>
        </Show>
        <p class="year-sub">
          Umami does not store search terms, so searches appear as a count
          without the words.
        </p>
      </YearSection>

      <Show when={props.site.activity.busiest}>
        <YearSection tone="light" ariaLabelledBy="busiest-hour">
          <h2 id="busiest-hour" class="year-title">
            {busiestTitle(props.site)}
          </h2>
          <p class="year-lead">
            Visits through the week and day, in UTC. Bigger dots mean more
            visits.
          </p>
          <ActivityHeatmap
            rows={props.site.activity.rows}
            max={props.site.activity.max}
            ariaLabel={`Visits by weekday and hour; busiest ${
              YEAR_REVIEW_WEEKDAYS[props.site.activity.busiest!.weekday]
            } at ${String(props.site.activity.busiest!.hour).padStart(
              2,
              "0",
            )}:00 UTC`}
          />
          <Show when={props.site.activity.busiestWeekday}>
            {(weekday) => (
              <p class="year-sub">
                {YEAR_REVIEW_WEEKDAYS[weekday().weekday]} is the busiest day of
                the week, with {pluralize(weekday().count, "visit")}.
              </p>
            )}
          </Show>
        </YearSection>
      </Show>

      <YearSection tone="c" ariaLabelledBy="where-visitors-are">
        <div class="year-two">
          <div>
            <h2 id="where-visitors-are" class="year-title">
              Where visitors are
            </h2>
            <p class="year-lead">Share of visitors by country this year.</p>
            <Show
              when={props.site.countries.length > 0}
              fallback={
                <p class="year-sub">
                  Umami has no country breakdown for this period.
                </p>
              }
            >
              <ul class="year-bars year-gap">
                <For each={props.site.countries}>
                  {(country) => (
                    <li>
                      <div class="year-bars-head">
                        <span>{country.name}</span>
                        <span>{shareLabel(country.share)}</span>
                      </div>
                      <div class="year-bars-track">
                        <i
                          class="year-bars-fill"
                          style={`width: ${barWidth(
                            country.count,
                            maxCount(props.site.countries),
                          )}%`}
                        />
                      </div>
                    </li>
                  )}
                </For>
              </ul>
              <Show when={props.site.countryCount > props.site.countries.length}>
                <p class="year-small">
                  Visitors came from {pluralize(props.site.countryCount, "country", "countries")}{" "}
                  and territories.
                </p>
              </Show>
            </Show>
          </div>
          <div>
            <Show when={props.site.devices.total > 0}>
              <p>
                <strong class="year-big">
                  {formatPercent(props.site.devices.phoneShare)} on a phone
                </strong>
                <span>
                  {formatPercent(props.site.devices.computerShare)} use a
                  computer and {formatPercent(props.site.devices.tabletShare)} a
                  tablet.
                </span>
              </p>
            </Show>
            <Show when={props.site.totals.averageVisitSeconds > 0}>
              <p class="year-gap">
                <strong class="year-big">
                  {formatVisitDuration(
                    props.site.totals.averageVisitSeconds,
                  )}
                </strong>
                <span class="year-small">
                  The average visit, estimated by Umami from page views.
                </span>
              </p>
            </Show>
            <Show when={props.site.totals.bounceRate > 0}>
              <p class="year-gap">
                <strong class="year-big">
                  {formatPercent(props.site.totals.bounceRate)}
                </strong>
                <span class="year-small">of visits left after one page.</span>
              </p>
            </Show>
            <Show when={props.site.systems.length > 0}>
              <h3 class="year-subtitle year-gap">Systems</h3>
              <p class="year-col-text">
                {systemsText(props.site.systems)}.
              </p>
            </Show>
          </div>
        </div>
        <Show when={props.site.referrers.length > 0}>
          <h3 class="year-subtitle year-gap">Where visitors came from</h3>
          <p class="year-sub">Domains that referred visitors this year.</p>
          <div class="year-cols">
            <For each={props.site.referrers}>
              {(referrer) => (
                <div>
                  <h4 class="year-col-title">{referrer.label}</h4>
                  <p class="year-col-text">
                    {pluralize(referrer.count, "visitor")}
                  </p>
                </div>
              )}
            </For>
          </div>
        </Show>
      </YearSection>

      <YearSection tone="a" ariaLabelledBy="traffic-through-the-year">
        <h2 id="traffic-through-the-year" class="year-title">
          {trafficTitle(props.site)}
        </h2>
        <p class="year-lead">Pageviews on Better BDSMLR each month.</p>
        <Show
          when={hasTraffic(props.site)}
          fallback={
            <p class="year-sub">
              Umami has no pageview history for this year yet.
            </p>
          }
        >
          <MonthlyBars
            months={monthBars(props.site)}
            bestMonth={props.site.bestMonth?.month ?? null}
            partialMonth={currentPartialMonth()}
            formatValue={formatCompact}
            ariaLabel="Pageviews each month in 2026"
          />
          <p class="year-sub">
            <Show when={props.site.bestMonth}>
              {(best) => (
                <>
                  {YEAR_REVIEW_MONTHS[best().month]} had the most pageviews,
                  with {formatNumber(best().pageviews)}.
                </>
              )}
            </Show>
            <Show when={props.site.trackingSince}>
              {(since) => (
                <>
                  {" "}
                  Umami started tracking on {formatLongDate(since())}, so
                  earlier months are empty.
                </>
              )}
            </Show>
            <Show when={currentPartialMonth() !== null}>
              {" "}This month is not over yet.
            </Show>
          </p>
        </Show>
      </YearSection>

      <Show
        when={
          props.site.pages.length > 0 || props.site.blogs.length > 0
        }
      >
        <YearSection tone="light" ariaLabelledBy="where-people-went">
          <h2 id="where-people-went" class="year-title">
            Where people went
          </h2>
          <p class="year-lead">The pages and blogs opened most this year.</p>
          <div class="year-two wide-left year-gap">
            <div>
              <h3 class="year-subtitle">Pages</h3>
              <Show
                when={props.site.pages.length > 0}
                fallback={
                  <p class="year-col-text">
                    Umami has no page breakdown for this period.
                  </p>
                }
              >
                <ol class="year-rank">
                  <For each={props.site.pages}>
                    {(page, index) => (
                      <li>
                        <b>{index() + 1}</b>
                        <span class="year-rank-tag">{page.label}</span>
                        <span class="year-rank-count">
                          {formatNumber(page.count)}
                        </span>
                      </li>
                    )}
                  </For>
                </ol>
              </Show>
            </div>
            <div>
              <h3 class="year-subtitle">Blogs</h3>
              <Show
                when={props.site.blogs.length > 0}
                fallback={
                  <p class="year-col-text">
                    No profile pages made the top pages this year.
                  </p>
                }
              >
                <ol class="year-rank">
                  <For each={props.site.blogs}>
                    {(blog, index) => (
                      <li>
                        <b>{index() + 1}</b>
                        <A
                          href={`/${encodeURIComponent(blog.label)}`}
                          class="year-rank-tag"
                        >
                          {blog.label}
                        </A>
                        <span class="year-rank-count">
                          {formatNumber(blog.count)}
                        </span>
                      </li>
                    )}
                  </For>
                </ol>
              </Show>
            </div>
          </div>
        </YearSection>
      </Show>
    </>
  );
}

function YourYearCta() {
  const { user, activeBlog } = useAuth();
  return (
    <YearSection tone="cta" id="your-2026" ariaLabelledBy="your-2026-title">
      <div class="year-two">
        <div>
          <h2 id="your-2026-title" class="year-title">
            Your 2026
          </h2>
          <p class="year-lead">
            Your posts, tags, reblogs and posting rhythm from your own blog
            this year. Only you can see them.
          </p>
          <Show when={user() && activeBlog()}>
            <p class="year-sub">
              Signed in for @{activeBlog()?.name}.
            </p>
          </Show>
          <div class="year-actions">
            <Show
              when={user()}
              fallback={
                <A
                  href="/login?next=%2F2026%2Fyou"
                  class="year-button year-button-primary"
                >
                  Sign in to see yours
                </A>
              }
            >
              <A href="/2026/you" class="year-button year-button-primary">
                Open your 2026
              </A>
            </Show>
          </div>
        </div>
        <div class="year-cols">
          <div>
            <h3 class="year-col-title">Top tags</h3>
            <p class="year-col-text">The tags you used most on your posts.</p>
          </div>
          <div>
            <h3 class="year-col-title">The tags that moved</h3>
            <p class="year-col-text">
              Your top tags from the first half and where they stood later.
            </p>
          </div>
          <div>
            <h3 class="year-col-title">Posting rhythm</h3>
            <p class="year-col-text">
              Your busiest month, weekday and hour in UTC.
            </p>
          </div>
          <div>
            <h3 class="year-col-title">Best of 2026</h3>
            <p class="year-col-text">
              Your most liked and reblogged posts, and the blogs you reblogged
              most.
            </p>
          </div>
        </div>
      </div>
    </YearSection>
  );
}

function HowNumbersAreMade(props: { site: SiteYearReview | null }) {
  return (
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
          Site numbers come from Umami, the cookieless analytics tool Better
          BDSMLR uses. Only aggregate counts are shown here.
        </li>
        <Show
          when={props.site?.trackingSince}
          fallback={
            <li>Umami counts cover January to December 2026.</li>
          }
        >
          {(since) => (
            <li>
              Umami started tracking on {formatLongDate(since())}, so months
              before then are empty. Hours and weekdays use UTC.
            </li>
          )}
        </Show>
        <li>
          Countries, devices, systems and referrers are shares of the visitors
          Umami counted. Percentages may not add up to 100 because of rounding.
        </li>
        <li>
          Actions come from the app's analytics events. Umami does not record
          search terms, post content or account identities.
        </li>
        <li>
          Your 2026 is calculated in your browser from your own blog and is not
          stored by Better BDSMLR. This browser keeps a short cached copy for a
          few hours.
        </li>
        <Show when={props.site?.generatedAt}>
          <li>
            Site numbers were last read on {formatDateTime(
              props.site?.generatedAt,
            )}.
          </li>
        </Show>
      </ul>
      <div class="year-footer-links">
        <A href="/">Home</A>
        <A href="/home">Following feed</A>
        <A href="/2026/you">Your 2026</A>
        <A href="/about">About analytics</A>
        <A href="/changelog">Changelog</A>
      </div>
    </YearSection>
  );
}

export default function Year2026Page() {
  const [site, setSite] = createSignal<SiteYearReview | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal("");
  let generation = 0;

  const load = async () => {
    const run = ++generation;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/year-review/site", {
        headers: { Accept: "application/json" },
      });
      const payload = await response.json().catch(() => null);
      if (
        !response.ok ||
        !payload ||
        typeof payload !== "object" ||
        !("totals" in payload)
      ) {
        const message =
          payload &&
          typeof payload === "object" &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : `Site stats failed with HTTP ${response.status}`;
        throw new Error(message);
      }
      if (run !== generation) return;
      setSite(payload as SiteYearReview);
    } catch (err: unknown) {
      if (run !== generation) return;
      setError(
        (err as Error)?.message || "Could not load site stats right now.",
      );
    } finally {
      if (run === generation) setLoading(false);
    }
  };

  onMount(() => {
    void load();
  });

  return (
    <YearPage>
      <Title>Better BDSMLR 2026</Title>
      <Meta
        name="description"
        content="Better BDSMLR in 2026: visitor numbers from Umami, the pages and blogs people opened, the busiest hour, and your own year in review."
      />
      <Hero
        site={site()}
        loading={loading()}
        error={error()}
        onRetry={() => void load()}
      />
      <Show when={site()} keyed>
        {(data) => <SiteSections site={data} />}
      </Show>
      <YourYearCta />
      <HowNumbersAreMade site={site()} />
    </YearPage>
  );
}
