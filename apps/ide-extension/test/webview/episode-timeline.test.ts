import { describe, expect, it } from "vitest";
import type { Scene } from "@kiro-shorts/core-parser";
import type { Episode } from "../../src/shared/episode";
import type { EpisodeReel } from "../../src/shared/episode-reel";
import {
  ACTIVITY_FRAMES,
  buildEpisodeTimeline,
  codeNarration,
  entryIndexAt,
  promptFrames,
  promptNarration,
} from "../../src/webview/reel/episode-timeline";
const EPISODE: Episode = {
  v: 1,
  id: "100-s1",
  sessionId: "s1",
  scope: "workspace",
  synthetic: false,
  startedAt: 50,
  stoppedAt: 100,
  writtenAt: 120,
  prompt: "Add a dark mode toggle. Keep the old theme too.",
  tools: [
    { name: "fsWrite", count: 2 },
    { name: "readFile", count: 1 },
  ],
  files: [],
  treeStart: "a".repeat(40),
  treeEnd: "b".repeat(40),
  changes: [{ status: "M", path: "src/theme.ts" }],
  eventCount: 5,
};
const SCENE: Scene = {
  kind: "code",
  durationInFrames: 150,
  path: "src/theme.ts",
  language: "typescript",
  before: { code: ["const a = 1;"], startLine: 10 },
  after: { code: ["const a = 1;", "const b = 2;", "const c = 3;"], startLine: 10 },
};
const REEL: EpisodeReel = {
  scenes: [SCENE, { ...SCENE, path: "src/toggle.ts", durationInFrames: 90 }],
  files: [{ status: "M", path: "src/theme.ts", line: 11, added: 2, removed: 0 }],
};
describe("episode timeline", () => {
  it("clamps the prompt duration to 60 + 12 per word within [90, 360]", () => {
    expect(promptFrames(null)).toBe(90);
    expect(promptFrames("one two")).toBe(90);
    expect(promptFrames("one two three four five")).toBe(120);
    expect(promptFrames(Array.from({ length: 40 }, () => "w").join(" "))).toBe(360);
  });
  it("narrates the prompt's first sentence, cut at 30 words", () => {
    expect(promptNarration(EPISODE.prompt)).toBe("Prompt: Add a dark mode toggle.");
    expect(promptNarration("Fix it!\nThen more")).toBe("Prompt: Fix it.");
    const long = Array.from({ length: 35 }, (_, i) => `w${i}`).join(" ");
    expect(promptNarration(long)).toBe(`Prompt: ${Array.from({ length: 30 }, (_, i) => `w${i}`).join(" ")}.`);
    expect(promptNarration(null)).toBe("No prompt was recorded.");
  });
  it("narrates the code range of the after step", () => {
    expect(codeNarration(SCENE)).toBe("src/theme.ts, lines 10 to 12.");
    expect(codeNarration({ ...SCENE, after: { code: ["x"], startLine: 4 } })).toBe("src/theme.ts, line 4.");
  });
  it("builds prompt, activity and one code entry per scene with running offsets", () => {
    const timeline = buildEpisodeTimeline(EPISODE, REEL, "kiro-shorts");
    expect(timeline.entries.map((entry) => [entry.kind, entry.from, entry.durationInFrames, entry.narration])).toEqual([
      ["prompt", 0, 180, "Prompt: Add a dark mode toggle."],
      ["activity", 180, ACTIVITY_FRAMES, "Kiro used 3 tools and changed 1 file."],
      ["code", 300, 150, "src/theme.ts, lines 10 to 12."],
      ["code", 450, 90, "src/toggle.ts, lines 10 to 12."],
    ]);
    expect(timeline.durationInFrames).toBe(540);
    expect(timeline.entries[0]).toMatchObject({ kind: "prompt", folder: "kiro-shorts" });
  });
  it("has no code entries without reel data and says when no files changed", () => {
    const timeline = buildEpisodeTimeline({ ...EPISODE, changes: [] }, null);
    expect(timeline.entries.map((entry) => entry.kind)).toEqual(["prompt", "activity"]);
    expect(timeline.entries[1]?.narration).toBe("Kiro changed no files.");
  });
  it("is deterministic", () => {
    expect(buildEpisodeTimeline(EPISODE, REEL)).toEqual(buildEpisodeTimeline(EPISODE, REEL));
  });
  it("finds the entry that holds a frame", () => {
    const { entries } = buildEpisodeTimeline(EPISODE, REEL);
    expect([0, 179, 180, 300, 449, 450, 10_000].map((frame) => entryIndexAt(entries, frame))).toEqual([
      0, 0, 1, 2, 2, 3, 3,
    ]);
  });
});
