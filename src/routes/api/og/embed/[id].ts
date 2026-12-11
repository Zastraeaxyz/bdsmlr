import type { APIEvent } from "@solidjs/start/server"
import { fetchPostDetail } from "~/lib/rssApi"
import { buildComponentEmbed } from "~/lib/socialGallery"

function publicOrigin(event: APIEvent): string {
  const requestUrl = new URL(event.request.url)
  const proto =
    event.request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    requestUrl.protocol.replace(":", "")
  const host = (
    event.request.headers.get("x-forwarded-host") ||
    event.request.headers.get("host") ||
    requestUrl.host
  )
    .split(",")[0]
    .trim()
  return `${proto}://${host}`
}

export async function GET(event: APIEvent) {
  const postId = Number(event.params.id)
  if (!Number.isInteger(postId) || postId <= 0) {
    return new Response("Not found", { status: 404 })
  }

  try {
    const data = await fetchPostDetail(postId)
    if (!data.post) return new Response("Not found", { status: 404 })

    const embed = await buildComponentEmbed(data.post, publicOrigin(event))
    if (!embed) return new Response("Not found", { status: 404 })

    return new Response(embed.json, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      },
    })
  } catch {
    return new Response("Not found", { status: 404 })
  }
}
