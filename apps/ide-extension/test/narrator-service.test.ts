import { describe, expect, it } from "vitest";
import type { CliResult, CliRunner } from "../src/host/narrator/cli-run";
import type { CliStatus } from "../src/host/narrator/cli-status";
import {
  NarratorService,
  narratorArgs,
  type LmResult,
  type NarrateJob,
  type NarratorDeps,
} from "../src/host/narrator/narrator-service";
import { DEFAULT_SETTINGS, type Settings } from "../src/shared/settings";
import { isStoryboard } from "../src/shared/storyboard";
import { sessionDigest, sessionStory } from "./fixtures/narrator-story";
const REPLY = JSON.stringify({
  title: "Warmer narrator",
  language: "en",
  persona: "ghost",
  mood: "calm",
  beats: [
    { kind: "hook", narration: "The narrator sounded cold." },
    { kind: "work", narration: "One prompt warmed it up." },
    { kind: "result", narration: "Now it whispers kindly." },
  ],
  codeMoment: null,
});
const READY: CliStatus = { cli: "ready", version: "kiro-cli 1.21.0", path: "C:\\Kiro-Cli\\kiro-cli.exe" };
const done = (stdout: string, code = 0): CliResult => ({ code, stdout, stderr: "", timedOut: false, failed: false });
interface Harness {
  service: NarratorService;
  calls: { args: string[]; stdin: string | undefined; cwd: string; timeoutMs: number }[];
  maxActive: () => number;
  removed: string[];
  detected: () => number;
}
function harness(answer: () => CliResult, status: CliStatus = READY, extra: Partial<NarratorDeps> = {}): Harness {
  const calls: Harness["calls"] = [];
  const removed: string[] = [];
  let active = 0;
  let peak = 0;
  let detections = 0;
  let dirs = 0;
  const runner: CliRunner = async (args, opts) => {
    calls.push({ args: [...args], stdin: opts.stdin, cwd: opts.cwd, timeoutMs: opts.timeoutMs });
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active -= 1;
    return answer();
  };
  const service = new NarratorService({
    detect: async () => {
      detections += 1;
      return status;
    },
    makeRunner: () => runner,
    makeTempDir: () => `tmp-${++dirs}`,
    removeDir: (path) => removed.push(path),
    ...extra,
  });
  return { service, calls, removed, maxActive: () => peak, detected: () => detections };
}
function job(storyId: string, settings: Partial<Settings> = {}): NarrateJob {
  const story = sessionStory("Make the narrator voice a little warmer.");
  return { story, digest: sessionDigest(), settings: { ...DEFAULT_SETTINGS, ...settings }, ctx: { storyId, memberIds: [storyId], hunkCount: 1 } };
}
describe("NarratorService", () => {
  it("writes an AI short through one headless run in a fresh temp dir", async () => {
    const h = harness(() => done("```json\n" + REPLY + "\n```"));
    const board = await h.service.narrate(job("s1"));
    expect(isStoryboard(board)).toBe(true);
    expect(board).toMatchObject({ source: "ai", model: "auto", storyId: "s1", fallbackReason: null, persona: "ghost" });
    expect(h.calls).toHaveLength(1);
    expect(h.calls[0]).toMatchObject({ args: ["chat", "--no-interactive", "--trust-tools="], cwd: "tmp-1", timeoutMs: 120000 });
    expect(h.calls[0]?.stdin).toContain("<story-digest>");
    expect(h.removed).toEqual(["tmp-1"]);
  });
  it("passes --model only for an explicit model id", async () => {
    const h = harness(() => done(REPLY));
    const board = await h.service.narrate(job("s1", { model: "claude-sonnet-4.5" }));
    expect(board.model).toBe("claude-sonnet-4.5");
    expect(h.calls[0]?.args).toEqual(["chat", "--no-interactive", "--trust-tools=", "--model", "claude-sonnet-4.5"]);
    expect(narratorArgs("auto")).toEqual(["chat", "--no-interactive", "--trust-tools="]);
    expect(narratorArgs("--trust-all-tools")).toEqual(["chat", "--no-interactive", "--trust-tools="]);
  });
  it("uses the template without detection for the template model", async () => {
    const h = harness(() => done(REPLY));
    const board = await h.service.narrate(job("s1", { model: "template" }));
    expect(board).toMatchObject({ source: "template", fallbackReason: "no-ai" });
    expect(h.detected()).toBe(0);
    expect(h.calls).toEqual([]);
  });
  it("falls back to the template when the CLI is missing or signed out, without a run", async () => {
    const missing = harness(() => done(REPLY), { cli: "missing", version: null, path: null });
    expect((await missing.service.narrate(job("s1"))).fallbackReason).toBe("cli-missing");
    const signedOut = harness(() => done(REPLY), { ...READY, cli: "signed-out" });
    expect((await signedOut.service.narrate(job("s1"))).fallbackReason).toBe("signed-out");
    expect([...missing.calls, ...signedOut.calls]).toEqual([]);
  });
  it("falls back with the right reason and never retries", async () => {
    const cases: [CliResult, string][] = [
      [{ code: null, stdout: "", stderr: "", timedOut: true, failed: false }, "timeout"],
      [done("", 1), "failed"],
      [{ code: null, stdout: "", stderr: "", timedOut: false, failed: true }, "failed"],
      [done("I could not do that, sorry."), "invalid-output"],
      [done(REPLY.replace("One prompt warmed it up.", "It changed src/voice.ts.")), "invalid-output"],
    ];
    for (const [result, reason] of cases) {
      const h = harness(() => result);
      const board = await h.service.narrate(job("s1"));
      expect(board).toMatchObject({ source: "template", model: null, fallbackReason: reason });
      expect(isStoryboard(board)).toBe(true);
      expect(h.calls).toHaveLength(1);
      expect(h.removed).toEqual(["tmp-1"]);
    }
  });
  it("gives the template with failed when detection throws, and removes the dir when the runner throws", async () => {
    const broken = harness(() => done(REPLY), READY, { detect: async () => Promise.reject(new Error("x")) });
    expect((await broken.service.narrate(job("s1"))).fallbackReason).toBe("failed");
    const throwing = harness(() => {
      throw new Error("spawn");
    });
    expect((await throwing.service.narrate(job("s1"))).fallbackReason).toBe("failed");
    expect(throwing.removed).toEqual(["tmp-1"]);
  });
  it("runs one job at a time and shares a job for the same story and members", async () => {
    const h = harness(() => done(REPLY));
    const first = h.service.narrate(job("s1"));
    const again = h.service.narrate(job("s1"));
    const other = h.service.narrate(job("s2"));
    const third = h.service.narrate(job("s3"));
    expect(again).toBe(first);
    await Promise.all([first, other, third]);
    expect(h.calls).toHaveLength(3);
    expect(h.maxActive()).toBe(1);
    const later = h.service.narrate(job("s1"));
    expect(later).not.toBe(first);
    await later;
    expect(h.calls).toHaveLength(4);
  });
  it("sends an lm: model to the IDE model, never to Kiro CLI", async () => {
    const asked: { id: string; prompt: string; timeoutMs: number }[] = [];
    const lm = async (id: string, prompt: string, timeoutMs: number): Promise<LmResult> => {
      asked.push({ id, prompt, timeoutMs });
      return { stdout: REPLY, failed: false, timedOut: false, missing: false };
    };
    const h = harness(() => done(REPLY), READY, { lm });
    const board = await h.service.narrate(job("s1", { model: "lm:copilot-gpt-4o" }));
    expect(isStoryboard(board)).toBe(true);
    expect(board).toMatchObject({ source: "ai", model: "lm:copilot-gpt-4o", fallbackReason: null, persona: "ghost" });
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ id: "copilot-gpt-4o", timeoutMs: 120000 });
    expect(asked[0]?.prompt.trimEnd().endsWith("Reply with only the JSON object.")).toBe(true);
    expect([h.calls, h.detected()]).toEqual([[], 0]);
    expect(narratorArgs("lm:copilot-gpt-4o")).toEqual(["chat", "--no-interactive", "--trust-tools="]);
  });
  it("falls back to the template for a missing, failing or invalid IDE model", async () => {
    const outcome = (patch: Partial<LmResult>): LmResult => ({ stdout: REPLY, failed: false, timedOut: false, missing: false, ...patch });
    const cases: [Partial<NarratorDeps>, string][] = [
      [{}, "lm-missing"],
      [{ lm: async () => outcome({ missing: true, stdout: "" }) }, "lm-missing"],
      [{ lm: async () => outcome({ timedOut: true, stdout: "" }) }, "timeout"],
      [{ lm: async () => outcome({ failed: true, stdout: "" }) }, "failed"],
      [{ lm: async () => outcome({ stdout: "No JSON here." }) }, "invalid-output"],
      [{ lm: async () => Promise.reject(new Error("x")) }, "failed"],
    ];
    for (const [extra, reason] of cases) {
      const h = harness(() => done(REPLY), READY, extra);
      const board = await h.service.narrate(job("s1", { model: "lm:copilot-gpt-4o" }));
      expect(board).toMatchObject({ source: "template", model: null, fallbackReason: reason });
      expect(isStoryboard(board)).toBe(true);
      expect(h.calls).toEqual([]);
    }
  });
  it("honours an injected timeout", async () => {
    const h = harness(() => done(REPLY), READY, { timeoutMs: 50 });
    await h.service.narrate(job("s1"));
    expect(h.calls[0]?.timeoutMs).toBe(50);
  });
});
