// Units and digit grouping of stat props: by hand, per language, with an
// English fallback for any other language.
import { describe, expect, it } from "vitest";
import { STATS } from "@kiro-shorts/scene-script";
import { formatCount, STAT_UNITS, statUnit } from "../../../src/reels/animated/props/stat-units";
describe("statUnit", () => {
  it("names every stat in English, Turkish and Spanish", () => {
    for (const language of ["en", "tr", "es"] as const) {
      for (const stat of STATS) {
        expect(STAT_UNITS[language][stat].one.length).toBeGreaterThan(0);
        expect(STAT_UNITS[language][stat].other.length).toBeGreaterThan(0);
      }
    }
  });
  it("uses the singular for one where the language has one", () => {
    expect(statUnit("added", 1, "en")).toBe("line added");
    expect(statUnit("added", 2, "en")).toBe("lines added");
    expect(statUnit("added", 0, "en")).toBe("lines added");
    expect(statUnit("turns", 1, "es")).toBe("indicación");
    expect(statUnit("turns", 3, "es")).toBe("indicaciones");
    expect(statUnit("added", 1, "tr")).toBe("satır eklendi");
    expect(statUnit("added", 8677, "tr")).toBe("satır eklendi");
  });
  it("falls back to English for an unknown language", () => {
    expect(statUnit("tests-failed", 2, "de")).toBe("tests failed");
    expect(statUnit("files", 1, "")).toBe("file");
  });
});
describe("formatCount", () => {
  it("groups digits by three with the language's separator", () => {
    expect(formatCount(8677, "en")).toBe("8,677");
    expect(formatCount(8677, "tr")).toBe("8.677");
    expect(formatCount(8677, "es")).toBe("8.677");
    expect(formatCount(1234567, "en")).toBe("1,234,567");
    expect(formatCount(1234567, "fr")).toBe("1,234,567");
  });
  it("leaves short numbers alone and rounds", () => {
    expect(formatCount(0, "en")).toBe("0");
    expect(formatCount(999, "tr")).toBe("999");
    expect(formatCount(1000, "tr")).toBe("1.000");
    expect(formatCount(41.6, "en")).toBe("42");
    expect(formatCount(-1500, "en")).toBe("-1,500");
    expect(formatCount(Number.NaN, "en")).toBe("0");
  });
});
