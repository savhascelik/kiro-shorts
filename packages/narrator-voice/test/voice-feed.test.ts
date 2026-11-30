// Voicing with a fake synthesizer: durations follow the clip, audioSrc is set,
// and the result stays a valid narrated manifest.
import { describe, expect, it } from "vitest";
import { PERSONAS } from "@kiro-shorts/core-parser";
import { TAIL_FRAMES, clipFrames } from "../src/frames";
import { PERSONA_VOICES } from "../src/personas";
import { clipFileName, referencedClips, voiceStoryboard } from "../src/voice-feed";
import type { Synthesizer } from "../src/voice-feed";
import { encodeWav16 } from "../src/wav";
import { storyboardManifest } from "./fixtures";

/** Returns `seconds` of silence at 24 kHz and records each call. */
function fakeSynth(seconds: number, calls: string[]): Synthesizer {
  return {
    async synthesize(text, voice, speed) {
      calls.push(`${voice}@${speed}: ${text}`);
      return { samples: new Float32Array(Math.round(24000 * seconds)), samplingRate: 24000 };
    },
  };
}

describe("clipFrames", () => {
  it("converts samples to frames and adds the tail", () => {
    expect(clipFrames(24000, 24000)).toBe(30 + TAIL_FRAMES);
    expect(clipFrames(1, 24000)).toBe(1 + TAIL_FRAMES);
    expect(clipFrames(0, 24000)).toBe(TAIL_FRAMES);
  });
});

describe("encodeWav16", () => {
  it("writes a 16-bit PCM mono RIFF header and clamped samples", () => {
    const wav = encodeWav16(new Float32Array([0, 1, -1, 2]), 24000);
    const view = new DataView(wav.buffer);
    expect(new TextDecoder().decode(wav.slice(0, 4))).toBe("RIFF");
    expect(new TextDecoder().decode(wav.slice(8, 12))).toBe("WAVE");
    expect(wav.length).toBe(44 + 4 * 2);
    expect(view.getUint32(24, true)).toBe(24000);
    expect(view.getUint16(34, true)).toBe(16);
    expect([1, 2, 3, 4].map((i) => view.getInt16(42 + i * 2, true))).toEqual([0, 32767, -32768, 32767]);
  });
});

describe("PERSONA_VOICES", () => {
  it("has a Kokoro voice and a sane speed for every persona", () => {
    expect(Object.keys(PERSONA_VOICES).sort()).toEqual([...PERSONAS].sort());
    for (const persona of PERSONAS) {
      expect(PERSONA_VOICES[persona].voice).toMatch(/^[ab][fm]_[a-z]+$/);
      expect(PERSONA_VOICES[persona].speed).toBeGreaterThan(0.5);
      expect(PERSONA_VOICES[persona].speed).toBeLessThan(2);
    }
  });
});

describe("voiceStoryboard", () => {
  it("stretches narrated scenes to their clip and sets audioSrc", async () => {
    const calls: string[] = [];
    const written: string[] = [];
    const voiced = await voiceStoryboard(storyboardManifest(), fakeSynth(3, calls), (name) => {
      written.push(name);
    });
    const [problem, code] = voiced.reels[0]!.scenes;
    expect(calls).toEqual(["am_puck@1.1: It lives! A greeting is born."]);
    expect(written).toEqual([clipFileName(0, 0)]);
    expect(problem?.audioSrc).toBe("r00-s00.wav");
    expect(problem?.durationInFrames).toBe(90 + TAIL_FRAMES);
    expect(code?.audioSrc).toBeUndefined();
    expect(code?.durationInFrames).toBe(120);
    expect(voiced.reels[0]!.durationInFrames).toBe(90 + TAIL_FRAMES + 120);
    expect([...referencedClips(voiced)]).toEqual(["r00-s00.wav"]);
  });

  it("never shortens a scene that is longer than its clip", async () => {
    const voiced = await voiceStoryboard(storyboardManifest(), fakeSynth(0.5, []), () => undefined);
    expect(voiced.reels[0]!.scenes[0]!.durationInFrames).toBe(60);
  });
});
