import { describe, expect, it } from "vitest";
import {
  SPIKE_CHECK_SESSION,
  buildEpisode,
  parseEpisode,
  parseEpisodeEvent,
  safeSessionId,
  type EpisodeEvent,
} from "../src/shared/episode";
const ev = (event: Partial<EpisodeEvent> & { trigger: string; at: number }): EpisodeEvent => ({
  v: 1,
  scope: "workspace",
  sessionId: "s1",
  ...event,
});
describe("safeSessionId", () => {
  it("replaces unsafe characters, caps the length and never returns empty", () => {
    expect(safeSessionId("sess_3745a0d5-8df8")).toBe("sess_3745a0d5-8df8");
    expect(safeSessionId("a/b\\c:d e.f")).toBe("a_b_c_d_e_f");
    expect(safeSessionId("x".repeat(200))).toHaveLength(80);
    expect(safeSessionId("")).toBe("unknown");
  });
});
describe("parseEpisodeEvent", () => {
  it("accepts a valid event and drops unknown fields", () => {
    const line = JSON.stringify({ ...ev({ trigger: "PostToolUse", at: 5, toolName: "fsWrite" }), extra: 1 });
    expect(parseEpisodeEvent(line)).toEqual(ev({ trigger: "PostToolUse", at: 5, toolName: "fsWrite" }));
    const test = ev({ trigger: "PostToolUse", at: 6, toolName: "executePwsh", test: "fail" });
    expect(parseEpisodeEvent(JSON.stringify(test))).toEqual(test);
  });
  it("rejects malformed JSON and wrong shapes without throwing", () => {
    for (const line of ["", "{", "[]", "null", '"x"']) expect(parseEpisodeEvent(line)).toBeNull();
    const base = ev({ trigger: "Stop", at: 1 });
    for (const bad of [
      { ...base, v: 2 },
      { ...base, at: "1" },
      { ...base, scope: "user" },
      { ...base, sessionId: 3 },
      { ...base, prompt: 3 },
      { ...base, promptRedactionFailed: false },
      { ...base, tree: 1 },
      { ...base, test: "ok" },
    ]) {
      expect(parseEpisodeEvent(JSON.stringify(bad))).toBeNull();
    }
  });
});
describe("buildEpisode and parseEpisode", () => {
  const events = [
    ev({ trigger: "UserPromptSubmit", at: 100, prompt: "do it", tree: "a".repeat(40) }),
    ev({ trigger: "PostToolUse", at: 100, toolName: "fsWrite" }),
    ev({ trigger: "PostToolUse", at: 100, toolName: "Zeta" }),
    ev({ trigger: "PostToolUse", at: 100, toolName: "fsWrite" }),
    ev({ trigger: "PostFileSave", at: 100, filePath: "src/b.ts" }),
    ev({ trigger: "PostFileSave", at: 100, filePath: "src/a.ts" }),
    ev({ trigger: "PostFileSave", at: 100, filePath: "src/b.ts" }),
    ev({ trigger: "Stop", at: 200, tree: "b".repeat(40) }),
  ];
  const stop = { at: 200, scope: "workspace" as const, sessionId: "s/1" };
  const episode = buildEpisode(events, stop, 210, [{ status: "M", path: "src/a.ts" }], "b".repeat(40));
  it("folds events into an episode", () => {
    expect(episode).toEqual({
      v: 1,
      id: "200-s_1",
      sessionId: "s/1",
      scope: "workspace",
      synthetic: false,
      startedAt: 100,
      stoppedAt: 200,
      writtenAt: 210,
      prompt: "do it",
      tools: [
        { name: "Zeta", count: 1 },
        { name: "fsWrite", count: 2 },
      ],
      files: ["src/a.ts", "src/b.ts"],
      treeStart: "a".repeat(40),
      treeEnd: "b".repeat(40),
      changes: [{ status: "M", path: "src/a.ts" }],
      eventCount: 8,
      testRuns: { passed: 0, failed: 0 },
    });
  });
  it("counts test outcomes into testRuns", () => {
    const runs = [
      ev({ trigger: "PostToolUse", at: 1, toolName: "executePwsh", test: "fail" }),
      ev({ trigger: "PostToolUse", at: 2, toolName: "executePwsh", test: "pass" }),
      ev({ trigger: "PostToolUse", at: 3, toolName: "executePwsh", test: "pass" }),
    ];
    expect(buildEpisode(runs, stop, 4, [], null).testRuns).toEqual({ passed: 2, failed: 1 });
  });
  it("parses a v0.1 episode without testRuns and drops an invalid one", () => {
    const { testRuns: _unused, ...old } = episode;
    expect(parseEpisode(JSON.stringify(old))).toEqual(old);
    expect(parseEpisode(JSON.stringify(old))).not.toHaveProperty("testRuns");
    for (const bad of [{ passed: -1, failed: 0 }, { passed: 1 }, "2/0", { passed: 1.5, failed: 0 }]) {
      const parsed = parseEpisode(JSON.stringify({ ...old, testRuns: bad }));
      expect(parsed).toEqual(old);
    }
  });
  it("marks the spike-check session synthetic and handles a lone Stop", () => {
    const lone = buildEpisode([], { ...stop, sessionId: SPIKE_CHECK_SESSION }, 1, [], null);
    expect(lone.synthetic).toBe(true);
    expect(lone.startedAt).toBeNull();
    expect(lone.prompt).toBeNull();
    expect(lone.treeStart).toBeNull();
  });
  it("round-trips through parseEpisode and rejects broken files", () => {
    expect(parseEpisode(JSON.stringify(episode))).toEqual(episode);
    expect(parseEpisode("not json")).toBeNull();
    expect(parseEpisode(JSON.stringify({ ...episode, tools: [{ name: "x", count: -1 }] }))).toBeNull();
    expect(parseEpisode(JSON.stringify({ ...episode, files: [1] }))).toBeNull();
    expect(parseEpisode(JSON.stringify({ ...episode, changes: [{ status: "M" }] }))).toBeNull();
    expect(parseEpisode(JSON.stringify({ ...episode, startedAt: "x" }))).toBeNull();
    expect(parseEpisode(JSON.stringify({ ...episode, synthetic: "no" }))).toBeNull();
  });
});
