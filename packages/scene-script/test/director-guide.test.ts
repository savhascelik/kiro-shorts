import { describe, expect, it } from "vitest";
import {
  ACTIONS,
  CAMERA_MOVES,
  CAST_IDS,
  EFFECT_KINDS,
  ENTRANCES,
  EXPRESSIONS,
  MOODS,
  POSITIONS,
  PROP_KINDS,
  SET_IDS,
  SET_MOODS,
  STATS,
  BEAT_KINDS,
  directorGuideLines,
  setsForMood,
} from "../src/index";
const WORDS = new Set<string>([
  ...SET_IDS,
  ...CAMERA_MOVES,
  ...CAST_IDS,
  ...POSITIONS,
  ...ENTRANCES,
  ...ACTIONS,
  ...EXPRESSIONS,
  ...PROP_KINDS,
  ...STATS,
  ...EFFECT_KINDS,
  ...BEAT_KINDS,
  "from",
  "label",
  "stat",
]);
describe("SET_MOODS", () => {
  it("gives every set at least one mood and every mood at least two sets", () => {
    for (const set of SET_IDS) expect(SET_MOODS[set].length).toBeGreaterThan(0);
    for (const mood of MOODS) expect(setsForMood(mood).length).toBeGreaterThanOrEqual(2);
  });
});
describe("directorGuideLines", () => {
  const lines = directorGuideLines();
  const text = lines.join("\n");
  it("stays compact", () => {
    expect(lines.length).toBeLessThanOrEqual(14);
    for (const line of lines) expect(line.startsWith("- ")).toBe(true);
  });
  it("quotes only vocabulary values and cue keys", () => {
    const quoted = [...text.matchAll(/"([^"]+)"/g)].map((match) => match[1] ?? "");
    expect(quoted.length).toBeGreaterThan(20);
    expect(quoted.filter((word) => !WORDS.has(word))).toEqual([]);
  });
  it("covers sets by mood, camera rhythm, cast, openings, endings and variety", () => {
    for (const mood of MOODS) expect(text).toContain(`${mood}: `);
    for (const set of SET_IDS) expect(text).toContain(`"${set}"`);
    expect(text).toContain("same camera move in two shots in a row");
    expect(text).toContain("same set in two shots in a row");
    expect(text).toContain("At most one cameo");
    expect(text).toContain("face the middle");
    expect(text).toContain("at most two cast members");
    for (const word of ["flash", "iris", "cheer", "dance", "shrug", "facepalm", "wave", "tombstone", "lightning", "confetti"]) {
      expect(text).toContain(`"${word}"`);
    }
    expect(text).toContain("between 0 and 40");
  });
});
