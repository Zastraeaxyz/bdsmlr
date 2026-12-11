/**
 * Check whether a media URL is still alive. A 4xx means the signed URL is
 * gone; timeouts and 5xx are treated as live so a CDN hiccup does not drop a
 * good preview. HEAD is cheap and the BDSMLR CDN supports it.
 */
export async function isReachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(2500),
    })
    if (res.status === 405 || res.status === 501) return true
    return res.status < 400 || res.status >= 500
  } catch {
    return true
  }
}
