import { createSignal, createEffect, Show } from "solid-js";
import { FeedErrorNotice } from "~/components/FeedErrorNotice";
import { useSearchParams } from "@solidjs/router";
import { Title } from "@solidjs/meta";
import { SortField, SortOrder, type Post } from "~/lib/api";
import { useAuth } from "~/lib/useAuth";
import SortDropdown, { sortOptionLabel } from "~/components/SortDropdown";
import {
  fetchLikedPage,
  parseSort,
  serializeSort,
} from "~/lib/likedPosts";
import { createMediaGallery } from "~/lib/mediaGallery";
import { Page, PageHeader } from "~/components/Page";
import { FeedSkeleton, EmptyState } from "~/components/FeedStates";
import { LightBox } from "~/components/LightBox";
import ViewDropdown from "~/components/ViewDropdown";
import { AutoLoadMore } from "~/components/AutoLoadMore";
import { PostFeed } from "~/components/PostFeed";
import {
  loadFeedView,
  saveFeedView,
  type FeedView,
} from "~/lib/feedView";
import { trackEvent } from "~/lib/analytics";

export default function LikedPosts() {
  const { user, activeBlogId } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialSort = parseSort(searchParams.sort);
  const [posts, setPosts] = createSignal<Post[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [loadingMore, setLoadingMore] = createSignal(false);
  const [hasMore, setHasMore] = createSignal(true);
  const [error, setError] = createSignal("");
  const gallery = createMediaGallery({ posts: () => posts() });
  const [sortField, setSortField] = createSignal<number>(
    initialSort?.field ?? SortField.Date,
  );
  const [sortOrder, setSortOrder] = createSignal<number>(
    initialSort?.order ?? SortOrder.Descending,
  );
  const [view, setView] = createSignal<FeedView>(loadFeedView());
  let nextPageToken: string | null =
    typeof searchParams.page_token === "string" ? searchParams.page_token : null;

  // Every post id already on screen, and every cursor already spent. Both keep
  // the feed from appending the same page twice if the server repeats itself.
  const seenIds = new Set<number>();
  const seenTokens = new Set<string>();

  const syncUrl = (includeToken: boolean) => {
    const nonDefaultSort =
      sortField() !== SortField.Date || sortOrder() !== SortOrder.Descending;
    // Set missing keys to undefined explicitly: setSearchParams merges, so
    // omitting a key would leave the previous token or sort in the URL.
    setSearchParams(
      {
        page_token:
          includeToken && nextPageToken ? nextPageToken : undefined,
        sort: nonDefaultSort
          ? serializeSort(sortField(), sortOrder())
          : undefined,
      },
      { replace: true },
    );
  };

  const fetchLiked = async () => {
    const u = user();
    const blogId = activeBlogId();
    if (!u || !blogId) {
      setError("Not authenticated");
      setLoading(false);
      return;
    }
    const token = nextPageToken;
    seenIds.clear();
    seenTokens.clear();
    if (token) seenTokens.add(token);
    setLoading(true);
    setLoadingMore(false);
    setError("");
    setPosts([]);
    setHasMore(true);
    try {
      const page = await fetchLikedPage({
        blogId,
        sortField: sortField(),
        sortOrder: sortOrder(),
        pageToken: token,
        seen: seenIds,
        seenTokens,
      });
      setPosts(page.posts);
      nextPageToken = page.nextPageToken;
      setHasMore(!page.exhausted);
      // Keep the URL clean on the first page. A reload that started from a
      // token keeps its place, but a fresh visit does not get a token until the
      // visitor loads a second page.
      syncUrl(Boolean(token));
    } catch (err: unknown) {
      setError((err as Error)?.message || "Failed to load liked posts");
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    // Restart the feed when the viewer, active blog, or sort changes.
    user();
    activeBlogId();
    sortField();
    sortOrder();
    void fetchLiked();
  });

  const changeSort = (field: number, order: number) => {
    if (field === sortField() && order === sortOrder()) return;
    nextPageToken = null;
    setSortField(field);
    setSortOrder(order);
    setPosts([]);
    setHasMore(true);
    // Clear any token that belonged to the previous sort before the effect
    // fetches the first page of the new one.
    syncUrl(false);
  };

  const loadMore = async () => {
    const u = user();
    const blogId = activeBlogId();
    const token = nextPageToken;
    if (!u || !blogId || !hasMore() || loadingMore() || !token) return;
    setLoadingMore(true);
    try {
      const page = await fetchLikedPage({
        blogId,
        sortField: sortField(),
        sortOrder: sortOrder(),
        pageToken: token,
        seen: seenIds,
        seenTokens,
      });
      setPosts((prev) => [...prev, ...page.posts]);
      nextPageToken = page.nextPageToken;
      setHasMore(!page.exhausted);
      syncUrl(true);
    } catch (err: unknown) {
      setError((err as Error)?.message || "Failed to load more liked posts");
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <Page info="Liked posts">
      <Title>Liked posts — bbdsmlr</Title>
      <PageHeader title="Liked posts" description="Posts you liked on BDSMLR." />

      <div class="mb-3 flex items-center gap-2">
        <SortDropdown
          value={serializeSort(sortField(), sortOrder())}
          onChange={(sf, so) => {
            trackEvent("sort-change", {
              surface: "liked",
              sort: sortOptionLabel(sf, so),
            });
            changeSort(sf, so);
          }}
        />
        <ViewDropdown
          value={view()}
          onChange={(value) => {
            trackEvent("view-change", { surface: "liked", view: value });
            setView(value);
            saveFeedView(value);
          }}
        />
      </div>

      <Show when={error()}>
        <FeedErrorNotice message={error()} />
      </Show>

      <Show when={loading()}>
        <FeedSkeleton />
      </Show>

      <Show when={!loading()}>
        <Show
          when={posts().length > 0}
          fallback={<EmptyState>No liked posts yet.</EmptyState>}
        >
          <PostFeed
            posts={posts()}
            class={view() === "grid" ? "sm:grid sm:grid-cols-2" : undefined}
            onImageClick={(url, postId) => gallery.open(url, postId)}
          />
        </Show>
      </Show>

      <Show when={hasMore() && posts().length > 0}>
        <AutoLoadMore
          onLoad={() => {
            trackEvent("load-more", { surface: "liked" });
            void loadMore();
          }}
          loading={loadingMore()}
          ready={!loading()}
        />
      </Show>
      <LightBox gallery={gallery} />
    </Page>
  );
}
