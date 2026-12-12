import type { Post } from '~/lib/api'
import { getPostMediaItems, sanitizeHtml } from '~/lib/sanitize'

/**
 * BDSMLR sometimes returns posts with no media and no text at all. Only the
 * tags survive, so the card renders as an empty box with a tag list. For
 * example, https://bdsmlr.zastraea.xyz/ConstantFilthyThoughts/post/878907300
 * comes back from both get-post-detail and list-blog-activity with
 * `mediaRepresentation.items: []` and `content.html: "<p><br></p>"`.
 *
 * The API is the only source we have, so there is nothing to repair: the fix
 * is a profile feed option that hides these posts. Detection has to be careful
 * not to hide posts that only look empty in one field, so check every place a
 * post can carry visible content.
 */

const MEDIA_TAG_RE = /<(img|video|audio|iframe|source|embed)\b/i
const TAG_RE = /<[^>]*>/g
const SPACE_ENTITY_RE = /&(?:nbsp|#160|#xa0);/gi

export function htmlHasVisibleContent(html: string | undefined): boolean {
  if (!html) return false
  const sanitized = sanitizeHtml(html)
  if (!sanitized.trim()) return false
  if (MEDIA_TAG_RE.test(sanitized)) return true
  // Any other entity renders a real character, so only whitespace entities go.
  const text = sanitized
    .replace(SPACE_ENTITY_RE, ' ')
    .replace(TAG_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > 0
}

export function isEmptyPost(post: Post): boolean {
  if (getPostMediaItems(post).length > 0) return false
  if (post.title?.trim()) return false
  if (post.body?.trim()) return false

  const content = post.content
  if (!content) return true
  return (
    !htmlHasVisibleContent(content.html) &&
    !content.text?.trim() &&
    !content.title?.trim() &&
    !content.description?.trim() &&
    !content.url?.trim() &&
    !content.quoteText?.trim() &&
    !content.quoteSource?.trim()
  )
}

export function filterEmptyPosts(posts: Post[]): Post[] {
  return posts.filter((post) => !isEmptyPost(post))
}
