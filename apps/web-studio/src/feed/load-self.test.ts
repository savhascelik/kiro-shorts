// Self_Feed loader: the bundled payload is validated like Storyboard_JSON,
// and anything unusable falls back to `undefined` (the Demo_Feed).
import { describe, expect, it } from "vitest";
import { serializeReelFeed } from "@kiro-shorts/core-parser";
import { buildDemoFeed } from "./load-demo";
import { buildSelfFeed, SELF_FEED } from "./load-self";

describe("buildSelfFeed", () => {
  it("is undefined under Vitest, where the plugin provides a null payload", () => {
    expect(SELF_FEED).toBeUndefined();
  });

  it("returns undefined for a null payload", () => {
    expect(buildSelfFeed(null)).toBeUndefined();
  });

  it("builds a `self` feed from a valid payload and keeps its counts", () => {
    const demo = buildDemoFeed();
    const feed = buildSelfFeed({
      feedJson: serializeReelFeed(demo.manifest),
      exclusions: [],
      issueCount: 2,
    });
    expect(feed?.source).toBe("self");
    expect(feed?.manifest.reels.length).toBe(demo.manifest.reels.length);
    expect(feed?.issueCount).toBe(2);
  });

  it("returns undefined for invalid JSON or a feed without reels", () => {
    expect(buildSelfFeed({ feedJson: "{ nope", exclusions: [], issueCount: 0 })).toBeUndefined();
    const empty = JSON.parse(serializeReelFeed(buildDemoFeed().manifest)) as { reels: unknown[] };
    empty.reels = [];
    expect(
      buildSelfFeed({ feedJson: JSON.stringify(empty), exclusions: [], issueCount: 0 }),
    ).toBeUndefined();
  });
});
