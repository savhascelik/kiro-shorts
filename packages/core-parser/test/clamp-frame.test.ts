import { describe, it, expect } from "vitest";
import { clampFrame, CORE_PARSER_NAME } from "../src/index";

// Unit tests for clampFrame edge cases and the package identifier.
// Validates: Requirements 4.2, 4.6
describe("clampFrame", () => {
  it("maps a negative frame to 0", () => {
    expect(clampFrame(-1, 10)).toBe(0);
    expect(clampFrame(-500, 10)).toBe(0);
  });

  it("maps a frame at the end to totalFrames - 1", () => {
    expect(clampFrame(10, 10)).toBe(9);
  });

  it("maps a frame past the end to totalFrames - 1", () => {
    expect(clampFrame(25, 10)).toBe(9);
  });

  it("returns 0 for any frame when totalFrames is 1", () => {
    expect(clampFrame(0, 1)).toBe(0);
    expect(clampFrame(5, 1)).toBe(0);
    expect(clampFrame(-5, 1)).toBe(0);
  });

  it("leaves an in-range frame unchanged", () => {
    expect(clampFrame(0, 10)).toBe(0);
    expect(clampFrame(4, 10)).toBe(4);
    expect(clampFrame(9, 10)).toBe(9);
  });
});

describe("CORE_PARSER_NAME", () => {
  it("equals the package name", () => {
    expect(CORE_PARSER_NAME).toBe("@kiro-shorts/core-parser");
  });
});
