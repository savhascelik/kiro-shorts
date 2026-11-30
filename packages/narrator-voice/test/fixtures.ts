// A small deterministic feed and its narrated storyboard, for the check and voice tests.
import { serializeReelFeed, validateReelFeed } from "@kiro-shorts/core-parser";
import type { ReelFeedManifest } from "@kiro-shorts/core-parser";

export function feedManifest(): ReelFeedManifest {
  const value = {
    schemaVersion: 1,
    mode: "deterministic",
    generator: "@kiro-shorts/core-parser",
    composition: { width: 1080, height: 1920, fps: 30 },
    source: "self:kiro-shorts",
    reels: [
      {
        id: "commit-magic-move:abc:0",
        kind: "commit-magic-move",
        title: "feat: greet",
        durationInFrames: 180,
        scenes: [
          { kind: "problem", durationInFrames: 60, title: "feat: greet", text: "Add a greeting" },
          {
            kind: "code",
            durationInFrames: 120,
            path: "src/greet.ts",
            language: "typescript",
            before: { code: ["export const greet = 1;"], startLine: 1 },
            after: { code: ["export const greet = (n: string) => `Hi ${n}`;"], startLine: 1 },
          },
        ],
      },
    ],
  };
  const result = validateReelFeed(value);
  if (!result.ok) throw new Error("fixture feed is invalid");
  return result.manifest;
}

/** The feed with mode, persona, and narration added, as the reel-director would write it. */
export function storyboardManifest(): ReelFeedManifest {
  const feed = feedManifest();
  const reel = feed.reels[0]!;
  return {
    ...feed,
    mode: "narrated",
    reels: [
      {
        ...reel,
        persona: "mad-scientist",
        scenes: [
          { ...reel.scenes[0]!, narration: "It lives! A greeting is born." },
          reel.scenes[1]!,
        ],
      },
    ],
  };
}

export const text = (manifest: ReelFeedManifest): string => serializeReelFeed(manifest);
