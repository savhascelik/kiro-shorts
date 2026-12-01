import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOODS } from "../../src/shared/storyboard";
import {
  barSeconds,
  bedNotes,
  DUCK_GAIN,
  midiToHz,
  MOOD_PATTERNS,
  MusicBed,
  SCHEDULE_TICK_MS,
} from "../../src/webview/audio/music-bed";
import { noiseSamples } from "../../src/webview/audio/sound-effects";
import { fakeAudioEngine } from "./fake-audio-engine";
describe("bedNotes", () => {
  it("is identical across calls for every mood", () => {
    for (const mood of MOODS) expect(bedNotes(mood, 8)).toEqual(bedNotes(mood, 8));
  });
  it("plays one chord per bar, looping the mood's pattern", () => {
    const notes = bedNotes("eerie", 5);
    const chords = MOOD_PATTERNS.eerie.chords;
    const pad = (bar: number) => notes.filter((note) => note.bar === bar && note.duration === barSeconds("eerie"));
    expect(pad(0).map((note) => note.midi)).toEqual(expect.arrayContaining([...(chords[0] ?? [])]));
    expect(pad(4).map((note) => note.midi)).toEqual(pad(0).map((note) => note.midi));
    expect(Math.max(...notes.map((note) => note.start))).toBeLessThan(5 * barSeconds("eerie"));
  });
  it("tunes A4 to 440 Hz", () => {
    expect(midiToHz(69)).toBe(440);
    expect(midiToHz(81)).toBeCloseTo(880);
  });
});
describe("noiseSamples", () => {
  it("is seeded and stays in [-1, 1)", () => {
    const a = noiseSamples(256, 7);
    expect(Array.from(a)).toEqual(Array.from(noiseSamples(256, 7)));
    expect(Array.from(a)).not.toEqual(Array.from(noiseSamples(256, 8)));
    expect(Array.from(a).every((value) => value >= -1 && value < 1)).toBe(true);
  });
});
describe("MusicBed", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("schedules notes ahead of time and keeps looping", () => {
    const engine = fakeAudioEngine();
    const bed = new MusicBed(engine);
    bed.start("playful");
    expect(bed.playing).toBe(true);
    const first = engine.tones.length;
    expect(first).toBeGreaterThan(0);
    expect(engine.tones.every((tone) => tone.bus === "music")).toBe(true);
    engine.time = 10;
    vi.advanceTimersByTime(SCHEDULE_TICK_MS);
    expect(engine.tones.length).toBeGreaterThan(first);
    bed.stop();
  });
  it("ducks while speaking, restores afterwards, and stops the bus on stop", () => {
    const engine = fakeAudioEngine();
    const bed = new MusicBed(engine);
    bed.duck(true);
    expect(engine.gains).toEqual([]);
    bed.start("calm");
    bed.duck(true);
    bed.duck(false);
    expect(engine.gains.slice(-2)).toEqual([
      { bus: "music", value: DUCK_GAIN },
      { bus: "music", value: 1 },
    ]);
    bed.stop();
    expect(bed.playing).toBe(false);
    expect(engine.stops).toContain("music");
    const count = engine.tones.length;
    engine.time = 20;
    vi.advanceTimersByTime(SCHEDULE_TICK_MS * 3);
    expect(engine.tones.length).toBe(count);
  });
  it("plays nothing without Web Audio", () => {
    const engine = { ...fakeAudioEngine(), now: () => null };
    const bed = new MusicBed(engine);
    bed.start("eerie");
    expect(bed.playing).toBe(false);
  });
});
