import { describe, expect, it } from "vitest";
import { intentOf, loopRequested, recordingRequested } from "./showcase-keys";
import { buildShowcaseTimeline, MIN_BEAT_FRAMES, PAUSE_FRAMES } from "./short-timeline";
import type { BeatAudio, PackShort } from "./pack-types";
import { wavDurationMs } from "./wav";

const record = {
  storyboard: {
    beats: [
      { kind: "hook", narration: "One two three." },
      { kind: "code", narration: "Four five." },
      { kind: "result", narration: "Six." },
    ],
  },
  scene: null,
} as unknown as PackShort;

const audio = (durationMs: number, words: [string, number, number][]): BeatAudio => ({
  src: `blob:${durationMs}`,
  durationMs,
  words: words.map(([word, startMs, endMs]) => ({ word, startMs, endMs })),
});

describe("buildShowcaseTimeline", () => {
  it("sizes each beat from its audio and takes caption spans from the word times", () => {
    const beats = [
      audio(4000, [["One", 0, 500], ["two", 500, 1000], ["three.", 1000, 2000]]),
      audio(1000, [["Four", 0, 400], ["five.", 400, 900]]),
      audio(2000, [["Six.", 100, 900]]),
    ];
    const timeline = buildShowcaseTimeline(record, beats);
    // The code beat is dropped: this short has no code scene.
    expect(timeline.entries.map((e) => e.kind)).toEqual(["hook", "result"]);
    const [hook, result] = timeline.entries;
    expect(hook?.durationInFrames).toBe(120 + PAUSE_FRAMES);
    expect(hook?.spans.map((s) => [s.word, s.from, s.to])).toEqual([["One", 0, 15], ["two", 15, 30], ["three.", 30, 60]]);
    expect(result?.from).toBe(hook?.durationInFrames);
    expect(result?.spans[0]).toMatchObject({ word: "Six.", from: 3, to: 27 });
    expect(timeline.tracks).toHaveLength(2);
    expect(timeline.tracks[1]?.from).toBe(result?.from);
    expect(timeline.durationInFrames).toBe((hook?.durationInFrames ?? 0) + (result?.durationInFrames ?? 0));
  });

  it("falls back to text timing without audio and never makes a beat shorter than the minimum", () => {
    const timeline = buildShowcaseTimeline(record, null);
    expect(timeline.tracks).toEqual([]);
    expect(timeline.entries.every((e) => e.durationInFrames >= MIN_BEAT_FRAMES)).toBe(true);
    expect(timeline.entries[0]?.spans.map((s) => s.word)).toEqual(["One", "two", "three."]);
  });
});

describe("wavDurationMs", () => {
  const wav = (samples: number, rate = 24000, channels = 1): ArrayBuffer => {
    const buf = new ArrayBuffer(44 + samples * 2);
    const view = new DataView(buf);
    const text = (at: number, value: string): void => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
    text(0, "RIFF");
    view.setUint32(4, 36 + samples * 2, true);
    text(8, "WAVE");
    text(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, rate, true);
    view.setUint16(34, 16, true);
    text(36, "data");
    view.setUint32(40, samples * 2, true);
    return buf;
  };
  it("reads the length of a mono 16-bit WAV", () => {
    expect(wavDurationMs(wav(24000))).toBe(1000);
    expect(wavDurationMs(wav(12000))).toBe(500);
  });
  it("rejects other formats and short input", () => {
    expect(wavDurationMs(wav(100, 24000, 2))).toBeNull();
    expect(wavDurationMs(new ArrayBuffer(10))).toBeNull();
  });
});

describe("showcase keys", () => {
  it("maps keys to intents", () => {
    expect(intentOf(" ")).toBe("toggle");
    expect(intentOf("ArrowRight")).toBe("next");
    expect(intentOf("P")).toBe("previous");
    expect(intentOf("r")).toBe("record");
    expect(intentOf("3")).toEqual({ jump: 2 });
    expect(intentOf("0")).toBeNull();
    expect(intentOf("x")).toBeNull();
  });
  it("reads the page options", () => {
    expect(recordingRequested("?record", "")).toBe(true);
    expect(recordingRequested("?record=0", "")).toBe(false);
    expect(recordingRequested("", "#record")).toBe(true);
    expect(recordingRequested("", "")).toBe(false);
    expect(loopRequested("?loop=1")).toBe(true);
    expect(loopRequested("")).toBe(false);
  });
});
