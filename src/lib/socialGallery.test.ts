import { describe, expect, it } from 'vitest'
import type { Post } from '~/lib/api'
import {
  MAX_COMPONENT_EMBED_BYTES,
  MAX_GALLERY_ITEMS,
  buildComponentEmbed,
  galleryMediaFromPost,
} from '~/lib/socialGallery'
import { GIF_ORIGINAL_WITH_MP4_ALTERNATES } from '~/lib/mediaFixtures'

const ORIGIN = 'https://bdsmlr.zastraea.xyz'

function mediaPost(
  id: number,
  items: Array<{
    url: string
    mimeType?: string | null
    poster?: string
  }>,
): Post {
  return {
    id,
    blogName: 'testblog',
    type: 2,
    mediaRepresentation: {
      kind: 3,
      items: items.map((item) => ({
        kind: item.mimeType?.startsWith('video/') ? 2 : 1,
        original: { url: item.url, mimeType: item.mimeType },
        alternates: [],
        ...(item.poster ? { poster: { url: item.poster } } : {}),
      })),
    },
  }
}

const videoPost = mediaPost(
  1,
  Array.from({ length: 4 }, (_, index) => ({
    url: `https://cdn.test/video-${index}.mp4`,
    mimeType: 'video/mp4',
  })),
)

const imagePost = mediaPost(
  2,
  Array.from({ length: 12 }, (_, index) => ({
    url: `https://cdn.test/image-${index}.jpg`,
    mimeType: 'image/jpeg',
  })),
)

const mixedPost = mediaPost(3, [
  { url: 'https://cdn.test/one.jpg', mimeType: 'image/jpeg' },
  { url: 'https://cdn.test/two.mp4', mimeType: 'video/mp4' },
])

describe('galleryMediaFromPost', () => {
  it('keeps every supported media item in order', () => {
    expect(galleryMediaFromPost(videoPost)).toEqual(
      Array.from({ length: 4 }, (_, index) => ({
        url: `https://cdn.test/video-${index}.mp4`,
        type: 'video',
      })),
    )
  })

  it('caps a large post at ten items', () => {
    expect(galleryMediaFromPost(imagePost)).toHaveLength(MAX_GALLERY_ITEMS)
  })

  it('handles mixed images and videos', () => {
    expect(galleryMediaFromPost(mixedPost)).toEqual([
      { url: 'https://cdn.test/one.jpg', type: 'image' },
      { url: 'https://cdn.test/two.mp4', type: 'video' },
    ])
  })

  it('uses the mp4 alternate for a GIF post', () => {
    expect(galleryMediaFromPost(GIF_ORIGINAL_WITH_MP4_ALTERNATES)).toEqual([
      {
        url: 'https://ocdn012.bdsmlr.com/uploads/photos/2026/05/170839/bdsmlr-170839-nQ31xdXIZN.mp4?e=1&t=CCCC&cb=DDDD',
        type: 'video',
      },
    ])
  })

  it('skips unsupported formats and duplicate URLs', () => {
    const post = mediaPost(4, [
      { url: 'https://cdn.test/clip.avi', mimeType: 'video/x-msvideo' },
      { url: 'https://cdn.test/poster.bmp', mimeType: 'image/bmp' },
      { url: 'https://cdn.test/one.jpg', mimeType: 'image/jpeg' },
      { url: 'https://cdn.test/one.jpg', mimeType: 'image/jpeg' },
      { url: 'https://cdn.test/two.webp', mimeType: 'image/webp' },
    ])

    expect(galleryMediaFromPost(post)).toEqual([
      { url: 'https://cdn.test/one.jpg', type: 'image' },
      { url: 'https://cdn.test/two.webp', type: 'image' },
    ])
  })
})

describe('buildComponentEmbed', () => {
  it('returns null for a single media item', () => {
    const post = mediaPost(5, [
      { url: 'https://cdn.test/one.jpg', mimeType: 'image/jpeg' },
    ])
    expect(buildComponentEmbed(post, ORIGIN)).toBeNull()
  })

  it('builds a container with a text display and a media gallery', () => {
    const embed = buildComponentEmbed(videoPost, ORIGIN)

    expect(embed).not.toBeNull()
    expect(embed!.payload.component.type).toBe(17)
    expect(embed!.media).toHaveLength(4)

    const text = embed!.payload.component.components[0]
    expect(text.type).toBe(10)
    if (text.type === 10) {
      expect(text.content).toContain(
        `${ORIGIN}/testblog/post/1`,
      )
    }

    const gallery = embed!.payload.component.components[1]
    expect(gallery.type).toBe(12)
    if (gallery.type === 12) {
      expect(gallery.items).toHaveLength(4)
      expect(gallery.items[0].media.url).toBe('https://cdn.test/video-0.mp4')
    }

    expect(new TextEncoder().encode(embed!.json).length).toBeLessThanOrEqual(
      MAX_COMPONENT_EMBED_BYTES,
    )
  })

  it('trims items until the payload fits under the byte limit', () => {
    const longUrl = `https://cdn.test/${'a'.repeat(260)}.jpg`
    const post = mediaPost(
      6,
      Array.from({ length: 10 }, () => ({
        url: longUrl,
        mimeType: 'image/jpeg',
      })),
    )
    // The duplicate URLs collapse to one item, so use unique URLs instead.
    const uniquePost = mediaPost(
      6,
      Array.from({ length: 10 }, (_, index) => ({
        url: `${longUrl.slice(0, -4)}-${index}.jpg`,
        mimeType: 'image/jpeg',
      })),
    )

    const embed = buildComponentEmbed(uniquePost, ORIGIN)

    expect(embed).not.toBeNull()
    expect(embed!.media.length).toBeGreaterThanOrEqual(2)
    expect(embed!.media.length).toBeLessThan(MAX_GALLERY_ITEMS)
    expect(new TextEncoder().encode(embed!.json).length).toBeLessThanOrEqual(
      MAX_COMPONENT_EMBED_BYTES,
    )
    expect(buildComponentEmbed(post, ORIGIN)).toBeNull()
  })

  it('labels a reblog', () => {
    const post: Post = {
      ...videoPost,
      variant: 2,
      originBlogName: 'originalblog',
    }
    const embed = buildComponentEmbed(post, ORIGIN)
    const text = embed!.payload.component.components[0]
    expect(text.type).toBe(10)
    if (text.type === 10) {
      expect(text.content).toContain('Reblogged by @testblog')
    }
  })
})
