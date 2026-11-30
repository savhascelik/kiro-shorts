import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseEpisode } from "../src/shared/episode";
import { runRecorder, type RecorderDeps } from "../src/recorder/run-recorder";
let root: string;
let trees: string[];
const diffCalls: [string, string][] = [];
const deps: RecorderDeps = {
  snapshot: () => trees.shift() ?? null,
  diff: (_cwd, from, to) => {
    diffCalls.push([from, to]);
    return [{ status: "M", path: "src/a.ts" }];
  },
  now: () => 9999,
};
const episodesDir = (): string => join(root, ".kiro", "episodes");
const episodeFiles = (): string[] => readdirSync(episodesDir()).filter((name) => name.endsWith(".episode.json"));
const openFiles = (): string[] =>
  existsSync(join(episodesDir(), "open")) ? readdirSync(join(episodesDir(), "open")) : [];
function call(argv: string[], payload: object, startedAt: number) {
  return runRecorder({ argv, stdinText: JSON.stringify(payload), cwd: root, env: {}, startedAt }, deps);
}
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ks-run-"));
  trees = ["a".repeat(40), "b".repeat(40)];
  diffCalls.length = 0;
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});
describe("runRecorder", () => {
  it("records a prompt-to-stop episode without printing anything", async () => {
    const write = vi.spyOn(process.stdout, "write");
    const errWrite = vi.spyOn(process.stderr, "write");
    expect(await call(["UserPromptSubmit"], { session_id: "s1", prompt: "set API_KEY=abc123" }, 100)).toBeNull();
    expect(openFiles()).toEqual(["workspace-s1.jsonl"]);
    await call(["PostToolUse"], { session_id: "s1", tool_name: "fsWrite", tool_input: { x: 1 } }, 150);
    await call(["PostToolUse"], { session_id: "s1", tool_name: "fsWrite" }, 160);
    const episode = await call(["Stop"], { session_id: "s1", hook_event_name: "Stop" }, 200);
    expect(write).not.toHaveBeenCalled();
    expect(errWrite).not.toHaveBeenCalled();
    expect(episodeFiles()).toEqual(["200-s1.episode.json"]);
    expect(openFiles()).toEqual([]);
    expect(readFileSync(join(episodesDir(), ".gitignore"), "utf8")).toBe("*\n");
    const text = readFileSync(join(episodesDir(), "200-s1.episode.json"), "utf8");
    expect(text).not.toContain("abc123");
    const parsed = parseEpisode(text);
    expect(parsed).toEqual(episode);
    expect(parsed?.prompt).toContain("[REDACTED]");
    expect(parsed).toMatchObject({
      startedAt: 100,
      stoppedAt: 200,
      writtenAt: 9999,
      tools: [{ name: "fsWrite", count: 2 }],
      treeStart: "a".repeat(40),
      treeEnd: "b".repeat(40),
      changes: [{ status: "M", path: "src/a.ts" }],
      eventCount: 4,
      synthetic: false,
    });
    expect(diffCalls).toEqual([["a".repeat(40), "b".repeat(40)]]);
  });
  it("writes an episode with a null prompt for a Stop without prior events", async () => {
    const episode = await call(["Stop"], { session_id: "lone" }, 300);
    expect(episodeFiles()).toEqual(["300-lone.episode.json"]);
    expect(episode).toMatchObject({ prompt: null, startedAt: null, changes: [], eventCount: 1 });
    expect(diffCalls).toEqual([]);
  });
  it("keeps global-scope events in their own open file", async () => {
    await call(["UserPromptSubmit"], { session_id: "s1", prompt: "workspace" }, 1);
    await call(["UserPromptSubmit", "--scope", "global"], { session_id: "s1", prompt: "global" }, 2);
    expect(openFiles().sort()).toEqual(["global-s1.jsonl", "workspace-s1.jsonl"]);
    const episode = await call(["Stop", "--scope", "global"], { session_id: "s1" }, 3);
    expect(episode).toMatchObject({ scope: "global", prompt: "global" });
    expect(openFiles()).toEqual(["workspace-s1.jsonl"]);
  });
  it("records nothing harmful for empty or invalid STDIN", async () => {
    await runRecorder({ argv: ["PostFileSave"], stdinText: "not json", cwd: root, env: {}, startedAt: 1 }, deps);
    expect(openFiles()).toEqual(["workspace-unknown.jsonl"]);
  });
});
