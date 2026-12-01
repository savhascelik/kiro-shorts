// Seeded randomness, motion helpers and the camera are deterministic pure
// functions of their inputs.
import { describe, expect, it } from "vitest";
import { CAMERA_MOVES } from "@kiro-shorts/scene-script";
import { cameraTransform } from "../../../src/reels/animated/camera";
import { blink, countUp, num, spring } from "../../../src/reels/animated/motion";
import { hashString, randomAt, seeded } from "../../../src/reels/animated/rng";
const take = (next: () => number, n: number) => Array.from({ length: n }, () => next());
describe("seeded", () => {
  it("gives the same sequence for the same seed and another for another seed", () => {
    expect(take(seeded("story-1"), 20)).toEqual(take(seeded("story-1"), 20));
    expect(take(seeded("story-1"), 20)).not.toEqual(take(seeded("story-2"), 20));
    expect(randomAt("story-1", 3)).toBe(randomAt("story-1", 3));
  });
  it("stays in [0, 1)", () => {
    for (const value of take(seeded("range"), 500)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
  it("hashes to a non-negative 32-bit integer", () => {
    const h = hashString("kiro-shorts");
    expect(Number.isInteger(h) && h >= 0 && h < 2 ** 32).toBe(true);
    expect(hashString("kiro-shorts")).toBe(h);
  });
});
describe("motion", () => {
  it("springs from 0 at its start toward 1", () => {
    expect(spring(0, 0)).toBe(0);
    expect(spring(-5, 0)).toBe(0);
    expect(spring(60, 0)).toBeCloseTo(1, 2);
  });
  it("blinks briefly and the same way for the same seed", () => {
    const frames = Array.from({ length: 300 }, (_, f) => blink(f, "ghost"));
    expect(frames.filter((open) => open < 1).length).toBeGreaterThan(0);
    expect(frames.filter((open) => open === 1).length).toBeGreaterThan(250);
    expect(frames).toEqual(Array.from({ length: 300 }, (_, f) => blink(f, "ghost")));
  });
  it("counts up to the target in 20 frames", () => {
    expect(countUp(0, 40)).toBe(0);
    expect(countUp(20, 40)).toBe(40);
    expect(countUp(299, 40)).toBe(40);
  });
  it("formats without a negative zero", () => {
    expect(num(-0.0001)).toBe("0.00");
    expect(num(1.236)).toBe("1.24");
  });
});
describe("cameraTransform", () => {
  it("gives the same transform for the same cue and frame", () => {
    for (const move of CAMERA_MOVES) {
      const cue = { move, from: 0, durationInFrames: 120 };
      for (const frame of [0, 15, 60, 299]) {
        expect(cameraTransform(cue, frame, 120, "seed")).toBe(cameraTransform(cue, frame, 120, "seed"));
      }
    }
  });
  it("keeps a static camera still and zooms a push-in", () => {
    const cue = { move: "static" as const, from: 0, durationInFrames: 300 };
    expect(cameraTransform(cue, 0, 300)).toBe(cameraTransform(cue, 200, 300));
    const push = { move: "push-in" as const, from: 0, durationInFrames: 300 };
    expect(cameraTransform(push, 0, 100)).toContain("scale(1.0000)");
    expect(cameraTransform(push, 100, 100)).toContain("scale(1.1200)");
  });
  it("clamps the cue to the beat and holds the start before it", () => {
    const pan = { move: "pan-left" as const, from: 20, durationInFrames: 300 };
    expect(cameraTransform(pan, 0, 90)).toBe(cameraTransform(pan, 20, 90));
    expect(cameraTransform(pan, 90, 90)).toBe(cameraTransform(pan, 200, 90));
    expect(cameraTransform(pan, 0, 90)).not.toBe(cameraTransform(pan, 90, 90));
  });
  it("whip-pans within the first 8 frames, then holds", () => {
    const whip = { move: "whip-pan" as const, from: 10, durationInFrames: 300 };
    expect(cameraTransform(whip, 0, 300)).toBe(cameraTransform(whip, 10, 300));
    expect(cameraTransform(whip, 10, 300)).not.toBe(cameraTransform(whip, 14, 300));
    expect(cameraTransform(whip, 18, 300)).toBe(cameraTransform(whip, 200, 300));
    expect(cameraTransform(whip, 18, 300)).toContain("translate(-40.00px, 0.00px)");
  });
  it("punches the zoom past its target and settles by spring", () => {
    const punch = { move: "zoom-punch" as const, from: 0, durationInFrames: 300 };
    const scale = (frame: number) => Number(/scale\(([\d.]+)\)/.exec(cameraTransform(punch, frame, 300))?.[1]);
    expect(scale(0)).toBe(1);
    expect(Math.max(...Array.from({ length: 20 }, (_, f) => scale(f)))).toBeGreaterThan(1.1);
    expect(scale(120)).toBeCloseTo(1.1, 3);
  });
  it("drifts slowly on a diagonal with a small zoom", () => {
    const drift = { move: "drift" as const, from: 0, durationInFrames: 300 };
    expect(cameraTransform(drift, 0, 300)).toBe("translate(-24.00px, 14.40px) scale(1.0600) rotate(0.00deg)");
    expect(cameraTransform(drift, 300, 300)).toBe("translate(24.00px, -14.40px) scale(1.0900) rotate(0.00deg)");
    expect(cameraTransform(drift, 150, 300)).toBe("translate(0.00px, 0.00px) scale(1.0750) rotate(0.00deg)");
  });
  it("shakes with a seeded offset per frame", () => {
    const shake = { move: "shake" as const, from: 0, durationInFrames: 60 };
    expect(cameraTransform(shake, 10, 300, "a")).not.toBe(cameraTransform(shake, 11, 300, "a"));
    expect(cameraTransform(shake, 10, 300, "a")).not.toBe(cameraTransform(shake, 10, 300, "b"));
    expect(cameraTransform(shake, 100, 300, "a")).toBe(cameraTransform(shake, 200, 300, "b"));
  });
});
