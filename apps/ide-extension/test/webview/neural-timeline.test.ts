import { describe, expect, it } from "vitest";
import {
  buildStoryTimeline,
  MAX_NEURAL_BEAT_FRAMES,
  MIN_BEAT_FRAMES,
  NEURAL_LEAD_FRAMES,
  neuralBeatFrames,
  neuralSpans,
  type BeatTiming,
} from "../../src/webview/reel/story-timeline";
import { STORYBOARD } from "./story-fixtures";
const words = (list: string[], stepMs = 300): BeatTiming["words"] => list.map((word, i) => ({ word, startMs: i * stepMs, endMs: i * stepMs + stepMs - 40 }));
describe("neural timeline", () => {
  it("sizes a beat to its audio plus lead and tail, within the bounds", () => {
    expect(neuralBeatFrames({ durationMs: 5000, words: [] }, "work")).toBe(150 + NEURAL_LEAD_FRAMES + 18);
    expect(neuralBeatFrames({ durationMs: 500, words: [] }, "work")).toBe(MIN_BEAT_FRAMES);
    expect(neuralBeatFrames({ durationMs: 60_000, words: [] }, "work")).toBe(MAX_NEURAL_BEAT_FRAMES);
    expect(neuralBeatFrames({ durationMs: 1000, words: [] }, "code")).toBe(180);
  });
  it("syncs karaoke spans to the real word times, shifted by the lead", () => {
    const spans = neuralSpans("Kiro wrote tests", { durationMs: 900, words: words(["Kiro", "wrote", "tests"]) });
    expect(spans.map((span) => span.word)).toEqual(["Kiro", "wrote", "tests"]);
    expect(spans[0]?.from).toBe(NEURAL_LEAD_FRAMES);
    expect(spans[1]?.from).toBe(NEURAL_LEAD_FRAMES + 9);
    for (const [i, span] of spans.entries()) {
      expect(span.to).toBeGreaterThan(span.from);
      if (i > 0) expect(span.from).toBeGreaterThanOrEqual(spans[i - 1]?.from ?? 0);
    }
  });
  it("shows the narration's own words (digits) when the word counts match, else the spoken words", () => {
    expect(neuralSpans("93 tests", { durationMs: 600, words: words(["93", "tests"]) }).map((s) => s.word)).toEqual(["93", "tests"]);
    expect(neuralSpans("a b", { durationMs: 600, words: words(["ay", "bee", "extra"]) }).map((s) => s.word)).toEqual(["ay", "bee", "extra"]);
  });
  it("uses neural timing for the beats that have it and the system-voice timing for the others", () => {
    const plain = buildStoryTimeline(STORYBOARD, true);
    const timing: BeatTiming = { durationMs: 9000, words: words(["one", "two"]) };
    const mixed = buildStoryTimeline(STORYBOARD, true, [timing, null, null, null]);
    expect(mixed.entries[0]?.durationInFrames).toBe(neuralBeatFrames(timing, STORYBOARD.beats[0]?.kind ?? "hook"));
    expect(mixed.entries[0]?.spans.map((span) => span.word)).toEqual(["one", "two"]);
    expect(mixed.entries[1]?.durationInFrames).toBe(plain.entries[1]?.durationInFrames);
    expect(mixed.entries[1]?.from).toBe(mixed.entries[0]?.durationInFrames);
    expect(buildStoryTimeline(STORYBOARD, true, null)).toEqual(plain);
  });
});
