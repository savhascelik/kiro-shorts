import { describe, expect, it } from "vitest";
import {
  ACTIONS,
  CAMERA_MOVES,
  EFFECT_KINDS,
  EXPRESSIONS,
  MAX_CUE_FRAME,
  PROP_KINDS,
  SET_IDS,
  STATS,
  sceneVocabularyLines,
} from "../src/index";
describe("sceneVocabularyLines", () => {
  const text = sceneVocabularyLines().join("\n");
  it("lists every vocabulary value", () => {
    for (const value of [...SET_IDS, ...ACTIONS, ...PROP_KINDS, ...CAMERA_MOVES, ...EXPRESSIONS, ...STATS, ...EFFECT_KINDS]) {
      expect(text).toContain(`"${value}"`);
    }
  });
  it("states the frame limit", () => {
    expect(text).toContain(`0 to ${MAX_CUE_FRAME}`);
  });
  it("says flash and iris are transitions placed at frame 0", () => {
    expect(text).toContain('"flash", "iris" are transitions into the shot: place them at "from" 0.');
  });
});
