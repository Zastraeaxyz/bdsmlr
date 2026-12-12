import { describe, expect, it } from 'vitest'
import type { Post } from '~/lib/api'
import {
  filterEmptyPosts,
  htmlHasVisibleContent,
  isEmptyPost,
} from '~/lib/emptyPosts'

function post(overrides: Partial<Post> = {}): Post {
  return {
    id: 1,
    blogId: 2,
    blogName: 'example',
    type: 2,
    ...overrides,
  }
}

function imagePost(): Post {
  return post({
    mediaRepresentation: {
      kind: 1,
      items: [
        {
          original: {
            url: 'https://media.bdsmlr.com/feed/s3://ocdn012.bdsmlr.com/photo.jpg',
            mimeType: 'image/jpeg',
          },
        },
      ],
    },
  })
}

describe('htmlHasVisibleContent', () => {
  it('treats empty paragraphs and whitespace as empty', () => {
    expect(htmlHasVisibleContent(undefined)).toBe(false)
    expect(htmlHasVisibleContent('')).toBe(false)
    expect(htmlHasVisibleContent('<p><br></p>')).toBe(false)
    expect(htmlHasVisibleContent('<p>&nbsp;</p><p><br></p>')).toBe(false)
  })

  it('detects text, entities, and inline media', () => {
    expect(htmlHasVisibleContent('<p>Hello</p>')).toBe(true)
    expect(htmlHasVisibleContent('<p>&amp;</p>')).toBe(true)
    expect(
      htmlHasVisibleContent('<p><img src="https://example.com/a.jpg" /></p>'),
    ).toBe(true)
  })

  it('decodes escaped HTML string literals', () => {
    expect(htmlHasVisibleContent('"<p>Hello</p>"')).toBe(true)
    expect(htmlHasVisibleContent('"<p><br></p>"')).toBe(false)
  })
})

describe('isEmptyPost', () => {
  it('flags the real blank post shape', () => {
    expect(
      isEmptyPost(
        post({
          type: 2,
          title: '',
          body: '',
          content: {
            html: '<p><br></p>',
            text: null,
            title: null,
            description: null,
            url: null,
            quoteText: null,
            quoteSource: null,
          } as unknown as Post['content'],
          mediaRepresentation: { items: [], kind: 1 },
          tags: ['gif', 'bbc', 'interracial'],
        }),
      ),
    ).toBe(true)
  })

  it('keeps posts with media', () => {
    expect(isEmptyPost(imagePost())).toBe(false)
  })

  it('keeps posts with visible HTML', () => {
    expect(
      isEmptyPost(post({ content: { html: '<p>Some text</p>' } })),
    ).toBe(false)
    expect(
      isEmptyPost(
        post({
          mediaRepresentation: { items: [] },
          content: { html: '<p><img src="https://example.com/a.jpg" /></p>' },
        }),
      ),
    ).toBe(false)
  })

  it('keeps every other content field', () => {
    expect(isEmptyPost(post({ title: 'A title' }))).toBe(false)
    expect(isEmptyPost(post({ body: 'A body' }))).toBe(false)
    expect(isEmptyPost(post({ content: { text: 'A body' } }))).toBe(false)
    expect(isEmptyPost(post({ content: { title: 'A title' } }))).toBe(false)
    expect(isEmptyPost(post({ content: { description: 'A description' } }))).toBe(
      false,
    )
    expect(isEmptyPost(post({ content: { url: 'https://example.com' } }))).toBe(
      false,
    )
    expect(isEmptyPost(post({ content: { quoteText: 'A quote' } }))).toBe(false)
    expect(isEmptyPost(post({ content: { quoteSource: 'Someone' } }))).toBe(
      false,
    )
  })

  it('treats a post with no content at all as empty', () => {
    expect(isEmptyPost(post())).toBe(true)
  })
})

describe('filterEmptyPosts', () => {
  it('drops empty posts and preserves order', () => {
    const visible = imagePost()
    const empty = post({
      id: 3,
      content: { html: '<p><br></p>' },
      mediaRepresentation: { items: [] },
    })
    expect(filterEmptyPosts([visible, empty]).map((entry) => entry.id)).toEqual(
      [1],
    )
  })
})
