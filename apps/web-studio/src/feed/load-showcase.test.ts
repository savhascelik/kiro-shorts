// Showcase_Feed loader: validated like Storyboard_JSON, anything unusable
// falls back (narrator-voice Requirements 8.1, 10.4).
import { describe, expect, it } from "vitest";
import { serializeReelFeed } from "@kiro-shorts/core-parser";
import type { ReelFeedManifest } from "@kiro-shorts/core-parser";
import { buildDemoFeed } from "./load-demo";
import { buildShowcaseFeed, reelHasAudio, SHOWCASE_AUDIO_BASE } from "./load-showcase";

/** The Demo_Feed narrated, with a persona and one voiced scene on the first reel. */
function narrated(): ReelFeedManifest {
  const manifest = structuredClone(buildDemoFeed().manifest);
  manifest.mode = "narrated";
  const reel = manifest.reels[0]!;
  reel.persona = "crypt-keeper";
  reel.scenes[0] = { ...reel.scenes[0]!, narration: "It begins.", audioSrc: "r00-s00.wav" };
  return manifest;
}

describe("buildShowcaseFeed", () => {
  it("builds a narrated `showcase` feed from valid text", () => {
    const feed = buildShowcaseFeed(serializeReelFeed(narrated()));
    expect(feed?.source).toBe("showcase");
    expect(feed?.manifest.mode).toBe("narrated");
    expect(feed?.manifest.reels[0]?.persona).toBe("crypt-keeper");
  });

  it("returns undefined for missing, invalid, or empty text", () => {
    expect(buildShowcaseFeed(undefined)).toBeUndefined();
    expect(buildShowcaseFeed("{ nope")).toBeUndefined();
    const empty = { ...narrated(), reels: [] };
    expect(buildShowcaseFeed(serializeReelFeed(empty))).toBeUndefined();
  });

  it("rejects an audioSrc that is not a plain .wav file name", () => {
    const manifest = narrated();
    manifest.reels[0]!.scenes[0]!.audioSrc = "https://example.com/x.wav";
    expect(buildShowcaseFeed(serializeReelFeed(manifest))).toBeUndefined();
  });

  it("detects reels with audio and serves clips from the same origin", () => {
    const [voiced, silent] = narrated().reels;
    expect(reelHasAudio(voiced!)).toBe(true);
    expect(reelHasAudio(silent!)).toBe(false);
    expect(SHOWCASE_AUDIO_BASE).toMatch(/^\/.*showcase\/audio\/$/);
  });
});
