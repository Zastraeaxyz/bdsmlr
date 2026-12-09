import type { APIEvent } from "@solidjs/start/server";
import { isBdsmlrMediaUrl, mediaFilename } from "~/lib/legacyMedia";

const BASE = "https://bdsmlr.com";
const MAX_BYTES = 50 * 1024 * 1024;

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function csrfToken(html: string): string | null {
  return html.match(/<meta name="csrf-token" content="([^"]+)"/)?.[1] ?? null;
}

async function fetchCsrf(cookie: string, userAgent: string): Promise<string | null> {
  const res = await fetch(`${BASE}/dashboard`, {
    headers: {
      "User-Agent": userAgent,
      Accept: "text/html,application/xhtml+xml",
      Cookie: cookie,
    },
    redirect: "manual",
  });
  if (res.status >= 300 && res.status < 400) return null;
  return csrfToken(await res.text());
}

function extensionFor(contentType: string): string {
  const subtype = contentType.split("/")[1]?.split(";")[0]?.trim();
  if (!subtype) return "jpg";
  if (subtype === "jpeg") return "jpg";
  return subtype.replace(/[^a-z0-9]/gi, "") || "jpg";
}

export async function POST(event: APIEvent) {
  const cookie = event.request.headers.get("cookie") ?? "";
  const userAgent = event.request.headers.get("user-agent") ?? "Mozilla/5.0";

  let payload: { url?: string; token?: string; csrf?: string; blogId?: number | string };
  try {
    payload = await event.request.json();
  } catch {
    return json({ error: "Invalid request" }, 400);
  }

  const url = typeof payload.url === "string" ? payload.url : "";
  const token = typeof payload.token === "string" ? payload.token : "";
  const csrf = typeof payload.csrf === "string" ? payload.csrf : "";
  const blogId = String(payload.blogId ?? "");
  if (!url || !token || !blogId) {
    return json({ error: "Missing media, token, or blog" }, 400);
  }
  if (!isBdsmlrMediaUrl(url)) {
    return json({ error: "Only BDSMLR media can be copied" }, 400);
  }

  let media: Response;
  try {
    media = await fetch(url, {
      headers: {
        "User-Agent": userAgent,
        Accept: "image/*,video/*,*/*",
      },
      redirect: "follow",
    });
  } catch {
    return json({ error: "Could not download the existing image" }, 502);
  }
  if (!media.ok) {
    return json({ error: "Could not download the existing image" }, 502);
  }

  const contentType = media.headers.get("content-type") ?? "image/jpeg";
  if (!/^(?:image|video)\//i.test(contentType)) {
    return json({ error: "The existing file is not an image" }, 502);
  }

  const blob = await media.blob();
  if (blob.size === 0) {
    return json({ error: "The existing image was empty" }, 502);
  }
  if (blob.size > MAX_BYTES) {
    return json({ error: "The existing image is too large to copy" }, 413);
  }

  const csrfTokenValue = csrf || (await fetchCsrf(cookie, userAgent));
  if (!csrfTokenValue) {
    return json({ error: "Sign in again to edit drafts" }, 401);
  }

  const filename = mediaFilename(url, `photo.${extensionFor(contentType)}`);
  const form = new FormData();
  form.append("_token", token);
  form.append("blog", blogId);
  form.append("file", blob, filename);

  const upstream = await fetch(`${BASE}/savephotos`, {
    method: "POST",
    headers: {
      "User-Agent": userAgent,
      Accept: "application/json, text/plain, */*",
      "X-CSRF-TOKEN": csrfTokenValue,
      Origin: BASE,
      Referer: `${BASE}/dashboard`,
      Cookie: cookie,
    },
    body: form,
    redirect: "manual",
  });

  if (upstream.status >= 300 && upstream.status < 400) {
    return json({ error: "Sign in again to edit drafts" }, 401);
  }
  if (upstream.status === 429) {
    return json(
      {
        error:
          "BDSMLR is rate limiting requests right now. This usually clears in a minute or two.",
      },
      429,
    );
  }
  if (!upstream.ok) {
    return json({ error: "BDSMLR could not copy the existing image" }, 502);
  }

  return json({ ok: true }, 200);
}
