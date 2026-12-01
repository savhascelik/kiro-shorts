import { describe, expect, it } from "vitest";
import { extractJson, validateAiStoryboard, type ReplyContext } from "../src/host/narrator/storyboard-parse";
import { isStoryboard } from "../src/shared/storyboard";
const CTX: ReplyContext = { storyId: "1-s", memberIds: ["1-s", "2-t"], model: "claude-sonnet-4.5", language: "en", hunkCount: 2 };
const REPLY = {
  title: "The recorder learns to count tests",
  language: "en",
  persona: "crypt-keeper",
  mood: "eerie",
  beats: [
    { kind: "hook", narration: "A cursed recorder could not count its tests." },
    { kind: "work", narration: "Five workflow steps went to work on it." },
    { kind: "code", narration: "Here it reads every exit code." },
    { kind: "result", narration: "One test run still failed. The curse lingers." },
  ],
  codeMoment: 1,
};
const withBeat = (index: number, narration: string): unknown => ({
  ...REPLY,
  beats: REPLY.beats.map((beat, i) => (i === index ? { ...beat, narration } : beat)),
});
describe("extractJson", () => {
  it("reads fenced, bare and ANSI-wrapped output", () => {
    const json = JSON.stringify(REPLY);
    expect(extractJson("Here you go:\n```json\n" + json + "\n```\n")).toEqual(REPLY);
    expect(extractJson('```json\n{"a":1}\n```\nthen\n```json\n' + json + "\n```")).toEqual(REPLY);
    expect(extractJson(`> thinking\n${json}\nDone.`)).toEqual(REPLY);
    expect(extractJson(`\x1b[38;5;141m${json}\x1b[0m\x1b[?25h`)).toEqual(REPLY);
  });
  it("gives undefined when there is no JSON", () => {
    expect(extractJson("")).toBeUndefined();
    expect(extractJson("no braces here")).toBeUndefined();
    expect(extractJson("{ broken")).toBeUndefined();
    expect(extractJson("```json\nnot json\n```")).toBeUndefined();
  });
});
describe("validateAiStoryboard", () => {
  it("accepts a valid fenced reply and fills the context fields", () => {
    const result = validateAiStoryboard(extractJson("```json\n" + JSON.stringify(REPLY) + "\n```"), CTX);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(isStoryboard(result.storyboard)).toBe(true);
    expect(result.storyboard).toMatchObject({
      v: 1,
      storyId: "1-s",
      memberIds: ["1-s", "2-t"],
      source: "ai",
      model: "claude-sonnet-4.5",
      persona: "crypt-keeper",
      codeMoment: 1,
      fallbackReason: null,
    });
  });
  it("accepts a reply without a code beat and a null codeMoment", () => {
    const beats = REPLY.beats.filter((beat) => beat.kind !== "code");
    expect(validateAiStoryboard({ ...REPLY, beats, codeMoment: null }, CTX).ok).toBe(true);
  });
  it("rejects every deviation", () => {
    const bad: unknown[] = [
      null,
      "text",
      { ...REPLY, extra: 1 },
      withBeat(1, "x".repeat(161)),
      withBeat(1, "It changed apps/ide-extension/src/recorder.ts today."),
      withBeat(1, "See https://example.com for more."),
      withBeat(1, "The `recorder` module."),
      withBeat(1, "It now maps a => b."),
      withBeat(1, "The key was [REDACTED] all along."),
      withBeat(1, "Token ghp_0123456789abcdefghijklmnopqrstuvwxyzAB leaked."),
      withBeat(1, "   "),
      { ...REPLY, language: "tr" },
      { ...REPLY, persona: "vampire" },
      { ...REPLY, mood: "furious" },
      { ...REPLY, title: "" },
      { ...REPLY, title: "x".repeat(61) },
      { ...REPLY, title: "Two\nlines" },
      { ...REPLY, beats: REPLY.beats.slice(0, 1).concat(REPLY.beats.slice(3)) },
      { ...REPLY, beats: [...REPLY.beats.slice(0, 3), ...REPLY.beats.slice(1, 3), ...REPLY.beats.slice(1)] },
      { ...REPLY, beats: [REPLY.beats[1], ...REPLY.beats.slice(1)] },
      { ...REPLY, beats: [...REPLY.beats.slice(0, 3), REPLY.beats[1]] },
      { ...REPLY, beats: [REPLY.beats[0], REPLY.beats[2], REPLY.beats[2], REPLY.beats[3]] },
      { ...REPLY, codeMoment: null },
      { ...REPLY, codeMoment: 2 },
      { ...REPLY, codeMoment: -1 },
      { ...REPLY, codeMoment: "0" },
    ];
    expect(bad.map((value, index) => [index, validateAiStoryboard(value, CTX).ok]).filter(([, ok]) => ok)).toEqual([]);
  });
});
