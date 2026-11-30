import { describe, expect, it } from "vitest";
import { interpolate } from "../../src/player/interpolate";

describe("interpolate", () => {
  it("maps linearly inside the range", () => {
    expect(interpolate(0, [0, 10], [0, 1])).toBe(0);
    expect(interpolate(5, [0, 10], [0, 1])).toBe(0.5);
    expect(interpolate(10, [0, 10], [0, 1])).toBe(1);
    expect(interpolate(4, [0, 8], [100, 0])).toBe(50);
  });

  it("uses the matching segment of a multi-point range", () => {
    const input = [0, 10, 20];
    const output = [0, 100, 0];
    expect(interpolate(5, input, output)).toBe(50);
    expect(interpolate(10, input, output)).toBe(100);
    expect(interpolate(15, input, output)).toBe(50);
  });

  it("extends by default and clamps on request", () => {
    expect(interpolate(-5, [0, 10], [0, 1])).toBe(-0.5);
    expect(interpolate(20, [0, 10], [0, 1])).toBe(2);
    expect(interpolate(-5, [0, 10], [0, 1], { extrapolateLeft: "clamp" })).toBe(0);
    expect(interpolate(20, [0, 10], [0, 1], { extrapolateRight: "clamp" })).toBe(1);
    expect(interpolate(20, [0, 10], [0, 1], { extrapolateLeft: "clamp" })).toBe(2);
  });

  it("rejects ranges of different or too short length and non-increasing input", () => {
    expect(() => interpolate(0, [0], [0])).toThrow();
    expect(() => interpolate(0, [0, 1], [0, 1, 2])).toThrow();
    expect(() => interpolate(0, [0, 0], [0, 1])).toThrow();
    expect(() => interpolate(0, [1, 0], [0, 1])).toThrow();
  });

  it("is pure: the same input gives the same output", () => {
    const a = interpolate(3.7, [0, 2, 9], [1, -4, 6]);
    const b = interpolate(3.7, [0, 2, 9], [1, -4, 6]);
    expect(a).toBe(b);
  });
});
