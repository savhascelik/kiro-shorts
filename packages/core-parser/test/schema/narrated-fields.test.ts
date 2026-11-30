// Narrated-only fields `persona` (Reel) and `audioSrc` (Scene): example tests
// (narrator-voice Requirements 2.1–2.6, 10.3).
import { describe, expect, it } from "vitest";
import { serializeReelFeed, validateReelFeed } from "../../src/schema/index";
import type { ReelFeedManifest, ReelMode } from "../../src/schema/index";

function manifest(mode: ReelMode, reelExtra: object = {}, sceneExtra: object = {}): unknown {
  return {
    schemaVersion: 1,
    mode,
    generator: "@kiro-shorts/core-parser",
    composition: { width: 1080, height: 1920, fps: 30 },
    source: "test",
    reels: [
      {
        id: "r1",
        kind: "commit-magic-move",
        title: "Add greeting",
        ...reelExtra,
        durationInFrames: 60,
        scenes: [{ kind: "problem", durationInFrames: 60, title: "Add greeting", ...sceneExtra }],
      },
    ],
  };
}

function codes(value: unknown): string[] {
  const result = validateReelFeed(value);
  return result.ok ? [] : result.errors.map((error) => `${error.code} ${error.path}`);
}

describe("persona and audioSrc", () => {
  it("accepts every persona and a plain .wav file name in narrated mode", () => {
    for (const persona of ["crypt-keeper", "mad-scientist", "ghost"]) {
      const value = manifest("narrated", { persona }, { narration: "Boo.", audioSrc: "r00-s00.wav" });
      expect(codes(value)).toEqual([]);
    }
  });

  it("serializes persona after title and audioSrc after narration", () => {
    const result = validateReelFeed(
      manifest("narrated", { persona: "ghost" }, { narration: "Boo.", audioSrc: "a.wav" }),
    );
    if (!result.ok) throw new Error("expected a valid manifest");
    const reel = JSON.parse(serializeReelFeed(result.manifest)).reels[0];
    expect(Object.keys(reel)).toEqual(["id", "kind", "title", "persona", "durationInFrames", "scenes"]);
    expect(Object.keys(reel.scenes[0]).slice(-2)).toEqual(["narration", "audioSrc"]);
  });

  it("rejects an unknown persona", () => {
    expect(codes(manifest("narrated", { persona: "vampire" }))).toEqual(["invalid-value /reels/0/persona"]);
  });

  it("rejects audioSrc values that are not plain .wav file names", () => {
    for (const audioSrc of ["../x.wav", "a/b.wav", "x.mp3", "https://evil.example/x.wav", ".wav"]) {
      expect(codes(manifest("narrated", {}, { audioSrc }))).toEqual([
        "invalid-audio-src /reels/0/scenes/0/audioSrc",
      ]);
    }
  });

  it("rejects both fields in deterministic mode", () => {
    expect(codes(manifest("deterministic", { persona: "ghost" }, { audioSrc: "a.wav" }))).toEqual([
      "persona-in-deterministic-mode /reels/0/persona",
      "audio-in-deterministic-mode /reels/0/scenes/0/audioSrc",
    ]);
  });

  it("keeps a manifest without the new fields valid and unchanged", () => {
    const value = manifest("deterministic");
    const result = validateReelFeed(value);
    if (!result.ok) throw new Error("expected a valid manifest");
    const text = serializeReelFeed(result.manifest);
    expect(text).toBe(JSON.stringify(value, null, 2) + "\n");
    expect((result.manifest as ReelFeedManifest).reels[0]).not.toHaveProperty("persona");
  });
});
