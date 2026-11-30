// Structure_Check: only narrated-only fields may differ from the deterministic feed.
import { describe, expect, it } from "vitest";
import type { ReelFeedManifest } from "@kiro-shorts/core-parser";
import { checkStoryboard, formatProblem } from "../src/structure-check";
import { feedManifest, storyboardManifest, text } from "./fixtures";

const FEED = text(feedManifest());

function check(edit: (story: ReelFeedManifest) => void): string[] {
  const story = storyboardManifest();
  edit(story);
  return checkStoryboard(FEED, text(story)).map(formatProblem);
}

describe("checkStoryboard", () => {
  it("passes a storyboard that only adds mode, persona, and narration", () => {
    expect(check(() => undefined)).toEqual([]);
  });

  it("reports changed code, durations, and titles with indexes only", () => {
    expect(
      check((story) => {
        story.reels[0]!.scenes[1]!.after!.code = ["export const greet = 2;"];
      }),
    ).toEqual(["structure-changed reel=0 scene=1"]);
    expect(
      check((story) => {
        const reel = story.reels[0]!;
        reel.scenes[0]!.durationInFrames = 90;
        reel.durationInFrames = 210;
      }),
    ).toEqual(["structure-changed reel=0", "structure-changed reel=0 scene=0"]);
  });

  it("reports added or removed reels", () => {
    expect(check((story) => void story.reels.pop())).toEqual(["structure-changed"]);
  });

  it("requires narrated mode and a persona on every reel", () => {
    expect(
      check((story) => {
        story.mode = "deterministic";
        delete story.reels[0]!.persona;
        delete story.reels[0]!.scenes[0]!.narration;
      }),
    ).toEqual(["not-narrated", "missing-persona reel=0"]);
  });

  it("limits narration to 2 scenes per reel and 160 characters", () => {
    const long = "x".repeat(161);
    expect(
      check((story) => {
        for (const scene of story.reels[0]!.scenes) scene.narration = long;
      }),
    ).toEqual(["narration-too-long reel=0 scene=0", "narration-too-long reel=0 scene=1"]);
  });

  it("rejects invalid storyboard JSON without echoing its content", () => {
    expect(checkStoryboard(FEED, "{ secret narration").map(formatProblem)).toEqual([
      "invalid-storyboard",
    ]);
    expect(checkStoryboard("", text(storyboardManifest())).map(formatProblem)).toEqual(["invalid-feed"]);
  });
});
