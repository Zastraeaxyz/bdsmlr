import { afterEach, describe, expect, it, vi } from 'vitest'
import { postPreviewFromPost } from '~/lib/socialPreview'
import type { Post } from '~/lib/api'
import {
  GIF_ORIGINAL_WITH_DEAD_MP4_ALTERNATES,
  GIF_ORIGINAL_WITH_MP4_ALTERNATES,
  WEBP_ORIGINAL_WITH_DEAD_MP4_ALTERNATES,
} from '~/lib/mediaFixtures'

const ORIGIN = 'https://bdsmlr.zastraea.xyz'

const GIF_MP4 =
  'https://ocdn012.bdsmlr.com/uploads/photos/2026/05/170839/bdsmlr-170839-nQ31xdXIZN.mp4?e=1&t=CCCC&cb=DDDD'
const GIF_IMAGE =
  'https://ocdn012.bdsmlr.com/uploads/photos/2026/05/170839/bdsmlr-170839-nQ31xdXIZN.gif?e=1&t=AAAA&cb=BBBB'
const DEAD_MP4 =
  'https://ocdn012.bdsmlr.com/uploads/photos/2026/08/170839/bdsmlr-170839-3pjj815a2w.mp4?e=3&t=KKKK&cb=LLLL'
const DEAD_MP4_IMAGE =
  'https://ocdn012.bdsmlr.com/uploads/photos/2026/08/170839/bdsmlr-170839-3pjj815a2w.gif?e=3&t=IIII&cb=JJJJ'
const WEBP_IMAGE =
  'https://ocdn012.bdsmlr.com/uploads/photos/2026/01/9644334/bdsmlr-9644334-dSJ8vYpcy6.webp?e=2&t=EEEE&cb=FFFF'

const VIDEO_URL =
  'https://ocdn012.bdsmlr.com/uploads/videos/2026/05/170839/bdsmlr-170839-clip.mp4?e=1'
const POSTER_URL =
  'https://ocdn012.bdsmlr.com/uploads/videos/2026/05/170839/bdsmlr-170839-poster.jpg?e=1'

function stubHead(statuses: Record<string, number>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    const status = statuses[url] ?? 200
    return { ok: status >= 200 && status < 300, status } as Response
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const videoWithPoster: Post = {
  id: 900000010,
  blogName: 'Thecagestore',
  type: 3,
  mediaRepresentation: {
    kind: 2,
    items: [
      {
        kind: 2,
        original: {
          mimeType: 'video/mp4',
          width: 400,
          height: 768,
          url: VIDEO_URL,
        },
        alternates: [],
        poster: { url: POSTER_URL },
      },
    ],
  },
}

const videoWithoutPoster: Post = {
  id: 900000011,
  blogName: 'Thecagestore',
  type: 3,
  mediaRepresentation: {
    kind: 2,
    items: [
      {
        kind: 2,
        original: { mimeType: 'video/mp4', url: VIDEO_URL },
        alternates: [],
        poster: null,
      },
    ],
  },
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('postPreviewFromPost video previews', () => {
  it('turns a GIF with a live mp4 alternate into a video with the default frame', async () => {
    stubHead({ [GIF_MP4]: 200, [GIF_IMAGE]: 404 })

    const preview = await postPreviewFromPost(GIF_ORIGINAL_WITH_MP4_ALTERNATES, ORIGIN)

    expect(preview.type).toBe('video.other')
    expect(preview.video).toEqual({ url: GIF_MP4, type: 'video/mp4' })
    expect(preview.image).toBe(`${ORIGIN}/og-default.png`)
  })

  it('uses the poster image and known dimensions for a video', async () => {
    stubHead({ [VIDEO_URL]: 200, [POSTER_URL]: 200 })

    const preview = await postPreviewFromPost(videoWithPoster, ORIGIN)

    expect(preview.type).toBe('video.other')
    expect(preview.video).toEqual({
      url: VIDEO_URL,
      type: 'video/mp4',
      width: 400,
      height: 768,
    })
    expect(preview.image).toBe(POSTER_URL)
  })

  it('uses the default frame when a video has no poster', async () => {
    stubHead({ [VIDEO_URL]: 200 })

    const preview = await postPreviewFromPost(videoWithoutPoster, ORIGIN)

    expect(preview.type).toBe('video.other')
    expect(preview.image).toBe(`${ORIGIN}/og-default.png`)
  })

  it('falls back to the default frame when the poster is dead', async () => {
    stubHead({ [VIDEO_URL]: 200, [POSTER_URL]: 404 })

    const preview = await postPreviewFromPost(videoWithPoster, ORIGIN)

    expect(preview.type).toBe('video.other')
    expect(preview.image).toBe(`${ORIGIN}/og-default.png`)
  })

  it('keeps the GIF image preview when the mp4 alternate is dead', async () => {
    stubHead({ [DEAD_MP4]: 404, [DEAD_MP4_IMAGE]: 200 })

    const preview = await postPreviewFromPost(
      GIF_ORIGINAL_WITH_DEAD_MP4_ALTERNATES,
      ORIGIN,
    )

    expect(preview.type).toBe('article')
    expect(preview.video).toBeUndefined()
    expect(preview.image).toBe(DEAD_MP4_IMAGE)
  })

  it('does not advertise a dead alternate on a static image post', async () => {
    stubHead({})

    const preview = await postPreviewFromPost(
      WEBP_ORIGINAL_WITH_DEAD_MP4_ALTERNATES,
      ORIGIN,
    )

    expect(preview.type).toBe('article')
    expect(preview.video).toBeUndefined()
    expect(preview.image).toBe(WEBP_IMAGE)
  })

  it('falls back to the default image when a video URL is dead', async () => {
    stubHead({ [VIDEO_URL]: 404 })

    const preview = await postPreviewFromPost(videoWithoutPoster, ORIGIN)

    expect(preview.type).toBe('article')
    expect(preview.video).toBeUndefined()
    expect(preview.image).toBe(`${ORIGIN}/og-default.png`)
  })
})
