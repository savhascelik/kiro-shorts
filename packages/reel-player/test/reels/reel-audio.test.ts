import { describe, expect, it } from "vitest";
import type { Reel } from "@kiro-shorts/core-parser";
import { reelAudioTracks } from "../../src/reels/reel-audio";

const REEL: Reel = {
  id: "r1",
  kind: "commit-magic-move",
  title: "t",
  durationInFrames: 150,
  scenes: [
    { kind: "problem", durationInFrames: 30, audioSrc: "r00-s00.wav" },
    { kind: "result", durationInFrames: 60 },
    { kind: "result", durationInFrames: 60, audioSrc: "r00-s02.wav" },
  ],
};

describe("reelAudioTracks", () => {
  it("gives one track per Scene with audioSrc, in that Scene's slot", () => {
    expect(reelAudioTracks(REEL, "/showcase/audio/")).toEqual([
      { src: "/showcase/audio/r00-s00.wav", from: 0, durationInFrames: 30 },
      { src: "/showcase/audio/r00-s02.wav", from: 90, durationInFrames: 60 },
    ]);
  });

  it("gives no tracks without an audio base or without audioSrc", () => {
    expect(reelAudioTracks(REEL, undefined)).toEqual([]);
    const silent: Reel = { ...REEL, scenes: [{ kind: "problem", durationInFrames: 30 }] };
    expect(reelAudioTracks(silent, "/a/")).toEqual([]);
  });
});
