import type { Post } from "./api"
import { getPostMediaItems } from "./sanitize"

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

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length
}

/**
 * Pick the primary URL for each BDSMLR media item, in order, and keep only
 * formats Discord's media gallery accepts. GIF posts already prefer their live
 * `video/mp4` alternate here, because `getPostMediaItems` does that selection.
 */
export function galleryMediaFromPost(post: Post): GalleryMedia[] {
  const media: GalleryMedia[] = []
  const seen = new Set<string>()

  for (const item of getPostMediaItems(post)) {
    if (media.length >= MAX_GALLERY_ITEMS) break
    if (!/^https?:\/\//i.test(item.url)) continue
    if (item.url.length > 2048) continue

    const ext = extension(item.url)
    if (!ext) continue
    const supported =
      item.type === "video" ? VIDEO_EXTS.has(ext) : IMAGE_EXTS.has(ext)
    if (!supported) continue

    if (seen.has(item.url)) continue
    seen.add(item.url)
    media.push({ url: item.url, type: item.type })
  }

  return media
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
export function buildComponentEmbed(
  post: Post,
  origin: string,
): ComponentEmbedResult | null {
  const media = galleryMediaFromPost(post)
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
