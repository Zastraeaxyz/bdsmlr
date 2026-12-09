import { describe, expect, it } from "vitest";
import { isBdsmlrMediaUrl, mediaFilename } from "./legacyMedia";

describe("isBdsmlrMediaUrl", () => {
  it("accepts BDSMLR CDN URLs", () => {
    expect(isBdsmlrMediaUrl("https://ocdn012.bdsmlr.com/x.png")).toBe(true);
    expect(isBdsmlrMediaUrl("https://media.bdsmlr.com/feed/s3://x")).toBe(true);
  });

  it("rejects other hosts and schemes", () => {
    expect(isBdsmlrMediaUrl("https://example.com/x.png")).toBe(false);
    expect(isBdsmlrMediaUrl("http://ocdn012.bdsmlr.com/x.png")).toBe(false);
    expect(isBdsmlrMediaUrl("https://bdsmlr.com.evil.test/x.png")).toBe(false);
    expect(isBdsmlrMediaUrl("not a url")).toBe(false);
  });
});

describe("mediaFilename", () => {
  it("uses the URL filename", () => {
    expect(
      mediaFilename("https://ocdn012.bdsmlr.com/uploads/photos/x.webp?token=1"),
    ).toBe("x.webp");
  });

  it("falls back when the URL has no filename", () => {
    expect(mediaFilename("https://ocdn012.bdsmlr.com/", "photo.jpg")).toBe(
      "photo.jpg",
    );
  });
});
