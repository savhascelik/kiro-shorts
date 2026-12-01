import { describe, expect, it } from "vitest";
import { PERSONAS } from "@kiro-shorts/core-parser";
import { PERSONA_IDS, isShort, isStoryboard, type Storyboard } from "../src/shared/storyboard";
import { codeScene, FILES } from "./fixtures/narrator-story";
import { scriptFor } from "./webview/story-fixtures";
const BOARD: Storyboard = {
  v: 1,
  storyId: "1796112360117-sess_orchestrator",
  memberIds: ["1796112360117-sess_orchestrator", "1796112383734-sess_creator"],
  source: "ai",
  model: "auto",
  title: "The recorder learns to count tests",
  language: "en",
  persona: "mad-scientist",
  mood: "triumphant",
  beats: [
    { kind: "hook", narration: "Tonight the recorder learns to count." },
    { kind: "work", narration: "Three steps rewired it." },
    { kind: "result", narration: "The tests passed. It lives!" },
  ],
  codeMoment: null,
  fallbackReason: null,
};
describe("storyboard guards", () => {
  it("lists the same persona ids as core-parser", () => {
    expect([...PERSONA_IDS]).toEqual([...PERSONAS]);
  });
  it("accepts AI and template storyboards", () => {
    expect(isStoryboard(BOARD)).toBe(true);
    expect(isStoryboard({ ...BOARD, source: "template", model: null, fallbackReason: "signed-out", codeMoment: 0 })).toBe(true);
  });
  it("rejects wrong shapes", () => {
    const bad: unknown[] = [
      null,
      { ...BOARD, v: 2 },
      { ...BOARD, extra: true },
      { ...BOARD, storyId: "" },
      { ...BOARD, memberIds: [1] },
      { ...BOARD, source: "llm" },
      { ...BOARD, title: "" },
      { ...BOARD, title: "x".repeat(61) },
      { ...BOARD, language: "de" },
      { ...BOARD, persona: "vampire" },
      { ...BOARD, mood: "angry" },
      { ...BOARD, beats: BOARD.beats.slice(0, 2) },
      { ...BOARD, beats: [...BOARD.beats, ...BOARD.beats, BOARD.beats[0]] },
      { ...BOARD, beats: [{ kind: "hook", narration: "x".repeat(161) }, ...BOARD.beats.slice(1)] },
      { ...BOARD, beats: [{ kind: "intro", narration: "x" }, ...BOARD.beats.slice(1)] },
      { ...BOARD, codeMoment: -1 },
      { ...BOARD, codeMoment: 0.5 },
      { ...BOARD, fallbackReason: "timeout" },
      { ...BOARD, source: "template", fallbackReason: "bored" },
    ];
    expect(bad.filter((value) => isStoryboard(value))).toEqual([]);
  });
  it("accepts a short with a code scene and its file, or neither, and a script for its beats", () => {
    const scene = codeScene("src/a.ts", ["a"], ["b"]);
    const script = scriptFor(BOARD);
    expect(isShort({ storyboard: BOARD, scene, file: FILES[0], script })).toBe(true);
    expect(isShort({ storyboard: BOARD, scene: null, file: null, script })).toBe(true);
    expect(isShort({ storyboard: BOARD, scene: { ...scene, kind: "problem" }, file: null, script })).toBe(false);
    expect(isShort({ storyboard: { ...BOARD, v: 0 }, scene: null, file: null, script })).toBe(false);
    expect(isShort({ storyboard: BOARD, scene: null, file: { path: "x" }, script })).toBe(false);
    expect(isShort({ storyboard: BOARD, scene: null, script })).toBe(false);
    expect(isShort({ storyboard: BOARD, scene: null, file: null })).toBe(false);
    expect(isShort({ storyboard: BOARD, scene: null, file: null, script: null })).toBe(false);
    expect(isShort({ storyboard: BOARD, scene: null, file: null, script: { ...script, shots: script.shots.slice(1) } })).toBe(false);
  });
});
