import { describe, expect, it } from "vitest";
import type { EpisodeEvent } from "../src/shared/episode";
import { STREAM_PROMPT_MAX, parseStreamEvent, toStreamEvent } from "../src/shared/stream";
import { streamDir, streamFilePath } from "../src/recorder/stream-store";
import { join } from "node:path";
const base = { v: 1, at: 5, trigger: "Stop", sessionId: "s1", cwd: "/w" };
describe("parseStreamEvent", () => {
  it("parses a full valid line and keeps only known fields", () => {
    const line = JSON.stringify({
      ...base,
      prompt: null,
      promptRedactionFailed: true,
      toolName: "fsWrite",
      filePath: "src/a.ts",
      episodeId: "5-s1",
      extra: "dropped",
    });
    expect(parseStreamEvent(line)).toEqual({
      ...base,
      prompt: null,
      promptRedactionFailed: true,
      toolName: "fsWrite",
      filePath: "src/a.ts",
      episodeId: "5-s1",
    });
    expect(parseStreamEvent(JSON.stringify(base))).toEqual(base);
  });
  it("returns null for invalid lines without throwing", () => {
    for (const line of [
      "",
      "not json",
      "[]",
      "null",
      JSON.stringify({ ...base, v: 2 }),
      JSON.stringify({ ...base, at: "5" }),
      JSON.stringify({ ...base, cwd: undefined }),
      JSON.stringify({ ...base, sessionId: 1 }),
      JSON.stringify({ ...base, prompt: 3 }),
      JSON.stringify({ ...base, promptRedactionFailed: false }),
      JSON.stringify({ ...base, toolName: 1 }),
      JSON.stringify({ ...base, filePath: null }),
      JSON.stringify({ ...base, episodeId: 7 }),
    ]) {
      expect(parseStreamEvent(line)).toBeNull();
    }
  });
});
describe("toStreamEvent", () => {
  const event: EpisodeEvent = {
    v: 1,
    at: 9,
    trigger: "UserPromptSubmit",
    scope: "global",
    sessionId: "s1",
    prompt: "a".repeat(STREAM_PROMPT_MAX + 500),
    toolName: "t",
    filePath: "f",
    tree: "b".repeat(40),
  };
  it("copies the event fields, adds cwd and caps the prompt", () => {
    const out = toStreamEvent(event, "/w");
    expect(out).toEqual({
      v: 1,
      at: 9,
      trigger: "UserPromptSubmit",
      sessionId: "s1",
      cwd: "/w",
      prompt: "a".repeat(STREAM_PROMPT_MAX),
      toolName: "t",
      filePath: "f",
    });
    expect(parseStreamEvent(JSON.stringify(out))).toEqual(out);
  });
  it("sets the episode id and keeps a failed redaction", () => {
    const failed: EpisodeEvent = { v: 1, at: 1, trigger: "Stop", scope: "global", sessionId: "s", prompt: null, promptRedactionFailed: true };
    expect(toStreamEvent(failed, "/w", "1-s")).toEqual({
      v: 1,
      at: 1,
      trigger: "Stop",
      sessionId: "s",
      cwd: "/w",
      prompt: null,
      promptRedactionFailed: true,
      episodeId: "1-s",
    });
  });
});
describe("stream paths", () => {
  it("uses one safe file per session under ~/.kiro/kiro-shorts/stream", () => {
    expect(streamDir("/h")).toBe(join("/h", ".kiro", "kiro-shorts", "stream"));
    expect(streamFilePath("/h", "a/b:c")).toBe(join("/h", ".kiro", "kiro-shorts", "stream", "a_b_c.jsonl"));
  });
});
