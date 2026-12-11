import type { Post } from "./api"
import { getPostMediaItems, type PostMediaItem } from "./sanitize"
import { isReachable } from "./mediaReachability"

export const MAX_GALLERY_ITEMS = 10
export const MAX_COMPONENT_EMBED_BYTES = 2900

const IMAGE_EXTS = new Set(["png", "gif", "jpg", "jpeg", "webp", "avif"])
const VIDEO_EXTS = new Set(["mp4", "webm", "mov"])

export interface GalleryMedia {
  url: string
  type: "image" | "video"
}

export interface DiscordMediaGalleryItem {
  media: { url: string }
}

export type DiscordComponent =
  | { type: 10; content: string }
  | { type: 12; items: DiscordMediaGalleryItem[] }

export interface DiscordComponentEmbed {
  component: {
    type: 17
    accent_color: number
    components: DiscordComponent[]
  }
}

export interface ComponentEmbedResult {
  payload: DiscordComponentEmbed
  json: string
  media: GalleryMedia[]
}

function extension(url: string): string | undefined {
  const ext = url.split("?")[0].split(".").pop()?.toLowerCase()
  return ext || undefined
}

function isSupportedMedia(url: string, type: "image" | "video"): boolean {
  if (!/^https?:\/\//i.test(url)) return false
  if (url.length > 2048) return false
  const ext = extension(url)
  if (!ext) return false
  return type === "video" ? VIDEO_EXTS.has(ext) : IMAGE_EXTS.has(ext)
}

function hasSupportedCandidate(item: PostMediaItem): boolean {
  return [item, ...item.fallbacks].some((candidate) =>
    isSupportedMedia(candidate.url, candidate.type),
  )
}

/**
 * A cheap synchronous check for the page render. The embed route performs the
 * real liveness checks; the page only needs to know whether a gallery is worth
 * linking.
 */
export function hasGalleryCandidates(post: Post): boolean {
  return (
    getPostMediaItems(post).filter(hasSupportedCandidate).length >= 2
  )
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length
}

type Reachable = (url: string) => Promise<boolean>

async function liveCandidate(
  item: PostMediaItem,
  reachable: Reachable,
): Promise<GalleryMedia | null> {
  const candidates = [item, ...item.fallbacks]
  for (let index = 0; index < candidates.length; index += 1) {
    const candidate = candidates[index]
    if (!isSupportedMedia(candidate.url, candidate.type)) continue

    // Primary static images are normally live. Probe video primaries and
    // fallbacks, where BDSMLR sometimes points at a dead mp4 alternate.
    if (index === 0 && candidate.type === "image") {
      return { url: candidate.url, type: "image" }
    }
    if (await reachable(candidate.url)) {
      return { url: candidate.url, type: candidate.type }
    }
  }
  return null
}

/**
 * Pick a live URL for each media item, in order. GIF posts that expose a dead
 * mp4 alternate fall back to the live GIF instead of producing an empty card.
 */
export async function galleryMediaFromPost(
  post: Post,
  reachable: Reachable = isReachable,
): Promise<GalleryMedia[]> {
  const items = getPostMediaItems(post).slice(0, MAX_GALLERY_ITEMS)
  const results = await Promise.all(
    items.map((item) => liveCandidate(item, reachable)),
  )

  const media: GalleryMedia[] = []
  const seen = new Set<string>()
  for (const result of results) {
    if (!result || seen.has(result.url)) continue
    seen.add(result.url)
    media.push(result)
  }
  return media.slice(0, MAX_GALLERY_ITEMS)
}

function buildPayload(
  text: string,
  media: GalleryMedia[],
): DiscordComponentEmbed {
  return {
    component: {
      type: 17,
      accent_color: 5793266,
      components: [
        { type: 10, content: text },
        {
          type: 12,
          items: media.map((item) => ({ media: { url: item.url } })),
        },
      ],
    },
  }
}

/**
 * Build a Discord component embed with a media gallery. Returns null when the
 * post has fewer than two usable items or even two items cannot fit under the
 * 3,000-byte payload limit.
 */
export async function buildComponentEmbed(
  post: Post,
  origin: string,
  reachable: Reachable = isReachable,
): Promise<ComponentEmbedResult | null> {
  const media = await galleryMediaFromPost(post, reachable)
  if (media.length < 2) return null

  const blogName = post.blogName || "BDSMLR"
  const url = `${origin}/${encodeURIComponent(blogName)}/post/${post.id}`
  const label =
    post.variant === 2 && post.originBlogName
      ? `Reblogged by @${blogName}`
      : `View post by @${blogName}`
  const text = `**[${label}](${url})**`

  let items = media.slice(0, MAX_GALLERY_ITEMS)
  while (items.length >= 2) {
    const payload = buildPayload(text, items)
    const json = JSON.stringify(payload)
    if (byteLength(json) <= MAX_COMPONENT_EMBED_BYTES) {
      return { payload, json, media: items }
    }
    items = items.slice(0, -1)
  }

  return null
}
