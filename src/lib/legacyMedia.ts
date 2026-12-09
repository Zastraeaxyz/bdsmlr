const MEDIA_HOST_RE = /^(?:[a-z0-9-]+\.)*bdsmlr\.com$/i;

/** Only allow re-fetching media from BDSMLR's own CDN hosts. */
export function isBdsmlrMediaUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && MEDIA_HOST_RE.test(url.hostname);
  } catch {
    return false;
  }
}

export function mediaFilename(value: string, fallback = "photo"): string {
  try {
    const name = decodeURIComponent(
      new URL(value).pathname.split("/").pop() ?? "",
    );
    return name && /\.[a-z0-9]+$/i.test(name) ? name : fallback;
  } catch {
    return fallback;
  }
}
