import { describe, expect, it } from "vitest";
import {
  beatFrames,
  buildStoryTimeline,
  entryIndexAt,
  MAX_BEAT_FRAMES,
  MIN_BEAT_FRAMES,
  MIN_CODE_FRAMES,
  PAUSE_FRAMES,
} from "../../src/webview/reel/story-timeline";
import { PERSONA_PROSODY } from "../../src/webview/audio/persona-voice";
import { SCRIPT, STORYBOARD } from "./story-fixtures";
describe("beatFrames", () => {
  it("is the speaking time at the persona's pace plus 30 frames and the persona's pauses", () => {
    const line = Array.from({ length: 12 }, () => "word").join(" ");
    expect(beatFrames(line, "ghost", "hook")).toBe(Math.round((12 / 2.1) * 30) + 30 + 30);
    expect(beatFrames(line, "mad-scientist", "hook")).toBe(Math.round((12 / 2.9) * 30) + 30 + 5);
    expect(beatFrames(line, "ghost", "hook")).toBeGreaterThan(beatFrames(line, "mad-scientist", "hook"));
  });
  it("clamps to [90, 300] with a 180-frame minimum for code", () => {
    expect(beatFrames("Done.", "crypt-keeper", "result")).toBe(MIN_BEAT_FRAMES);
    expect(beatFrames("Done.", "crypt-keeper", "code")).toBe(MIN_CODE_FRAMES);
    expect(beatFrames("word ".repeat(80), "ghost", "work")).toBe(MAX_BEAT_FRAMES);
  });
});
describe("PAUSE_FRAMES", () => {
  it("matches the lead and gap of each persona's voice", () => {
    for (const [persona, prosody] of Object.entries(PERSONA_PROSODY)) {
      expect(PAUSE_FRAMES[persona as keyof typeof PAUSE_FRAMES]).toBe(Math.round(((prosody.leadMs + prosody.gapMs) / 1000) * 30));
    }
  });
});
describe("buildStoryTimeline", () => {
  it("lays the beats end to end with their word spans", () => {
    const timeline = buildStoryTimeline(STORYBOARD, true);
    expect(timeline.entries.map((entry) => entry.kind)).toEqual(["hook", "work", "code", "result"]);
    let from = 0;
    for (const entry of timeline.entries) {
      expect(entry.from).toBe(from);
      expect(entry.spans.map((span) => span.word).join(" ")).toBe(entry.narration);
      from += entry.durationInFrames;
    }
    expect(timeline.durationInFrames).toBe(from);
  });
  it("drops the code beat when the short has no scene", () => {
    const timeline = buildStoryTimeline(STORYBOARD, false);
    expect(timeline.entries.map((entry) => entry.kind)).toEqual(["hook", "work", "result"]);
  });
  it("keeps the storyboard beat index of each entry, so the result picks the result shot", () => {
    expect(buildStoryTimeline(STORYBOARD, true).entries.map((entry) => entry.beat)).toEqual([0, 1, 2, 3]);
    const entries = buildStoryTimeline(STORYBOARD, false).entries;
    expect(entries.map((entry) => entry.beat)).toEqual([0, 1, 3]);
    for (const entry of entries) expect(SCRIPT.shots[entry.beat]).toBeDefined();
    expect(SCRIPT.shots[3]?.props.some((prop) => prop.kind === "test-tube")).toBe(true);
  });
  it("is deterministic", () => {
    expect(buildStoryTimeline(STORYBOARD, true)).toEqual(buildStoryTimeline(STORYBOARD, true));
  });
});
describe("entryIndexAt", () => {
  it("finds the entry holding a frame and holds the last one past the end", () => {
    const { entries, durationInFrames } = buildStoryTimeline(STORYBOARD, true);
    expect(entryIndexAt(entries, 0)).toBe(0);
    expect(entryIndexAt(entries, entries[1]?.from ?? 0)).toBe(1);
    expect(entryIndexAt(entries, durationInFrames + 50)).toBe(entries.length - 1);
  });
});
