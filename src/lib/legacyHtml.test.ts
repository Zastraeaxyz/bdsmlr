import { describe, expect, it } from "vitest";
import { imageUrl } from "./legacyHtml";

describe("imageUrl", () => {
  it("resolves relative draft paths", () => {
    expect(imageUrl("/uploads/photos/x.png")).toBe(
      "https://bdsmlr.com/uploads/photos/x.png",
    );
  });

  it("keeps absolute URLs", () => {
    expect(imageUrl("https://ocdn012.bdsmlr.com/x.png")).toBe(
      "https://ocdn012.bdsmlr.com/x.png",
    );
  });

  it("upgrades protocol-relative URLs", () => {
    expect(imageUrl("//cdn012.bdsmlr.com/x.png")).toBe(
      "https://cdn012.bdsmlr.com/x.png",
    );
  });

  it("unwraps the broken media proxy prefix", () => {
    expect(
      imageUrl(
        "https://media.bdsmlr.com/gallery-grid/s3://ocdn012.bdsmlr.com/x.png?token=1",
      ),
    ).toBe("https://ocdn012.bdsmlr.com/x.png?token=1");
  });
});
