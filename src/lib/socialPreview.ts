import {
  cachedGetBlog,
  cachedResolveIdentifier,
  fetchPostDetail,
} from "./rssApi";
import { getPostMediaItems, type PostMediaItem } from "./sanitize";
import type { Post } from "./api";
import { buildComponentEmbed } from "./socialGallery";
import { RESERVED_TOP_LEVEL } from "./appRoutes";

export interface SocialVideo {
  url: string;
  type: "video/mp4" | "video/webm" | "video/quicktime";
  width?: number;
  height?: number;
}

export interface SocialPreview {
  title: string;
  description: string;
  url: string;
  /** Omitted for videos so Discord can use the video's own frame instead. */
  image?: string;
  type: "website" | "profile" | "article" | "video.other";
  video?: SocialVideo;
  /** Linked JSON for a Discord component embed when the post has multiple media items. */
  componentEmbedHref?: string;
}

const SOCIAL_BOT =
  /discordbot|twitterbot|facebookexternalhit|slackbot|telegrambot|linkedinbot|pinterest|redditbot|embedly|whatsapp|skypeuripreview|vkshare|applebot|googlebot|bingbot|yandex|bot\b/i;

export function isSocialBot(userAgent: string): boolean {
  return SOCIAL_BOT.test(userAgent);
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) => {
      const value = Number(code);
      return Number.isFinite(value) ? String.fromCodePoint(value) : "";
    });
}

function cleanText(input?: string): string {
  if (!input) return "";
  return decodeEntities(
    input
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<\/(p|div|li|h[1-6])>/gi, " ")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

function absoluteUrl(value: string | undefined, origin: string): string {
  if (!value) return `${origin}/og-default.png`;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("//")) return `https:${value}`;
  return `${origin}${value.startsWith("/") ? "" : "/"}${value}`;
}

function canonical(origin: string, path: string): string {
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
}

function rootPreview(origin: string): SocialPreview {
  return {
    title: "Better BDSMLR",
    description:
      "An intuitive, modern, open source front-end for BDSMLR. Follow your feed, search posts, and stay connected. Read the code and contribute on GitHub.",
    url: `${origin}/`,
    image: `${origin}/og-default.png`,
    type: "website",
  };
}

async function profilePreview(
  username: string,
  origin: string,
): Promise<SocialPreview> {
  const fallback: SocialPreview = {
    title: `${username} on Better BDSMLR`,
    description: `Posts and updates from @${username} on BDSMLR.`,
    url: canonical(origin, `/${encodeURIComponent(username)}`),
    image: `${origin}/og-default.png`,
    type: "profile",
  };

  try {
    const resolved = await cachedResolveIdentifier(username);
    if (!resolved.blogId) return fallback;
    const data = await cachedGetBlog(resolved.blogId);
    const blog = data.blog;
    if (!blog) {
      return {
        ...fallback,
        title: `${username} on Better BDSMLR`,
        description: "This BDSMLR blog is private or unavailable.",
      };
    }
    const description = cleanText(blog.description);
    const displayName = blog.title?.trim();
    const title =
      displayName && displayName.toLowerCase() !== blog.name.toLowerCase()
        ? `${displayName} (@${blog.name})`
        : `@${blog.name} on Better BDSMLR`;
    return {
      title,
      description: description
        ? truncate(description, 220)
        : `Posts and updates from @${blog.name} on BDSMLR.`,
      url: canonical(origin, `/${encodeURIComponent(blog.name)}`),
      image: absoluteUrl(blog.avatarUrl || blog.coverUrl, origin),
      type: "profile",
    };
  } catch {
    return fallback;
  }
}

const DISCORD_VIDEO_TYPES: Record<string, SocialVideo["type"]> = {
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

function videoType(url: string): SocialVideo["type"] | null {
  const ext = url.split("?")[0].split(".").pop()?.toLowerCase();
  return ext ? (DISCORD_VIDEO_TYPES[ext] ?? null) : null;
}

/**
 * Discord only builds a player when it can measure the file, and a broken
 * media candidate should fall back instead of taking the whole preview down.
 * A 4xx means the signed URL is gone; timeouts and 5xx are treated as live so a
 * CDN hiccup does not drop a good preview.
 */
async function isReachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(2500),
    });
    if (res.status === 405 || res.status === 501) return true;
    return res.status < 400 || res.status >= 500;
  } catch {
    return true;
  }
}

function primaryImage(items: PostMediaItem[]): string | undefined {
  return items.find((item) => item.type === "image")?.url;
}

function imageCandidate(
  items: PostMediaItem[],
): { url: string; fallback: boolean } | undefined {
  const primary = primaryImage(items);
  if (primary) return { url: primary, fallback: false };
  for (const item of items) {
    const fallback = item.fallbacks.find((entry) => entry.type === "image");
    if (fallback) return { url: fallback.url, fallback: true };
  }
  return undefined;
}

export async function postPreviewFromPost(
  post: Post,
  origin: string,
): Promise<SocialPreview> {
  const blogName = post.blogName || "BDSMLR";
  const bodyText = cleanText(
    post.title ||
      post.content?.title ||
      post.content?.text ||
      post.body ||
      post.content?.html,
  );
  const tagLine = (post.tags ?? [])
    .slice(0, 4)
    .map((tag) => `#${tag}`)
    .join(" ");
  const isReblog = post.variant === 2 && !!post.originBlogName;
  const customBody = /^originally posted by/i.test(bodyText) ? "" : bodyText;
  const title = post.title
    ? `${blogName}: ${truncate(cleanText(post.title), 80)}`
    : isReblog
      ? `Reblogged by @${blogName}`
      : !bodyText && tagLine
        ? `${blogName}: ${tagLine}`
        : `${blogName} on Better BDSMLR`;

  let description: string;
  if (isReblog) {
    description = `Reblogged from @${post.originBlogName}.`;
    if (customBody) description += ` ${truncate(customBody, 140)}`;
    if (tagLine) description += ` ${tagLine}`;
  } else if (bodyText) {
    description = truncate(bodyText, 220);
  } else if (tagLine) {
    description = `A post from @${blogName} on BDSMLR. ${tagLine}`;
  } else {
    description = `A post from @${blogName} on BDSMLR.`;
  }

  const url = canonical(
    origin,
    `/${encodeURIComponent(blogName)}/post/${post.id}`,
  );
  const embedHref = buildComponentEmbed(post, origin)
    ? `${origin}/api/og/embed/${post.id}`
    : undefined;
  const items = getPostMediaItems(post);
  const videoItem = items.find(
    (item) => item.type === "video" && videoType(item.url),
  );

  if (videoItem && (await isReachable(videoItem.url))) {
    const poster = videoItem.poster ?? primaryImage(items);
    const image = poster ? absoluteUrl(poster, origin) : undefined;
    return {
      title,
      description,
      url,
      ...(image ? { image } : {}),
      ...(embedHref ? { componentEmbedHref: embedHref } : {}),
      type: "video.other",
      video: {
        url: videoItem.url,
        type: videoType(videoItem.url)!,
        ...(videoItem.width ? { width: videoItem.width } : {}),
        ...(videoItem.height ? { height: videoItem.height } : {}),
      },
    };
  }

  const image = imageCandidate(items);
  const usable =
    image && (!image.fallback || (await isReachable(image.url)))
      ? image.url
      : undefined;

  return {
    title,
    description,
    url,
    image: absoluteUrl(usable, origin),
    ...(embedHref ? { componentEmbedHref: embedHref } : {}),
    type: "article",
  };
}

async function postPreview(
  postId: number,
  origin: string,
): Promise<SocialPreview | null> {
  try {
    const data = await fetchPostDetail(postId);
    const post = data.post;
    if (!post) return null;
    return await postPreviewFromPost(post, origin);
  } catch {
    return null;
  }
}

export async function buildSocialPreview(url: URL): Promise<SocialPreview | null> {
  const origin = url.origin;
  const pathname = url.pathname.replace(/\/+$/, "") || "/";

  if (pathname === "/") return rootPreview(origin);

  const postMatch = pathname.match(/^\/(?:([^/]+)\/)?post\/(\d+)$/);
  if (postMatch) return postPreview(Number(postMatch[2]), origin);

  const profileMatch = pathname.match(/^\/([A-Za-z0-9_-]+)$/);
  if (profileMatch) {
    const username = profileMatch[1];
    if (!RESERVED_TOP_LEVEL.has(username.toLowerCase())) {
      return profilePreview(username, origin);
    }
  }

  return null;
}
