// Uses a temp workspace and a temp fake home dir: never the real ~/.kiro.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseEpisode } from "../src/shared/episode";
import { STREAM_PROMPT_MAX, parseStreamEvent, type StreamEvent } from "../src/shared/stream";
import { runRecorder, type RecorderDeps } from "../src/recorder/run-recorder";
let root: string;
let home: string;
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
function callHome(argv: string[], payload: object, startedAt: number) {
  return runRecorder({ argv, stdinText: JSON.stringify(payload), cwd: root, env: {}, startedAt, homeDir: home }, deps);
}
const streamFile = (): string => join(home, ".kiro", "kiro-shorts", "stream", "s1.jsonl");
function streamEvents(): StreamEvent[] {
  return readFileSync(streamFile(), "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => parseStreamEvent(line))
    .filter((event): event is StreamEvent => event !== null);
}
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ks-run-"));
  home = mkdtempSync(join(tmpdir(), "ks-home-"));
  trees = ["a".repeat(40), "b".repeat(40)];
  diffCalls.length = 0;
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
  rmSync(home, { recursive: true, force: true });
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
  it("appends global events to the central stream with the episode id on Stop", async () => {
    const write = vi.spyOn(process.stdout, "write");
    const errWrite = vi.spyOn(process.stderr, "write");
    await callHome(["UserPromptSubmit", "--scope", "global"], { session_id: "s1", prompt: "set API_KEY=abc123" }, 10);
    await callHome(["PostToolUse", "--scope", "global"], { session_id: "s1", tool_name: "fsWrite" }, 20);
    const episode = await callHome(["Stop", "--scope", "global"], { session_id: "s1" }, 30);
    expect(write).not.toHaveBeenCalled();
    expect(errWrite).not.toHaveBeenCalled();
    expect(episode?.id).toBe("30-s1");
    expect(episodeFiles()).toEqual(["30-s1.episode.json"]);
    const text = readFileSync(streamFile(), "utf8");
    expect(text).not.toContain("abc123");
    const events = streamEvents();
    expect(events.map((event) => event.trigger)).toEqual(["UserPromptSubmit", "PostToolUse", "Stop"]);
    expect(events.every((event) => event.cwd === root && event.sessionId === "s1")).toBe(true);
    expect(events[0]?.prompt).toContain("[REDACTED]");
    expect(events[1]?.toolName).toBe("fsWrite");
    expect(events[0]?.episodeId).toBeUndefined();
    expect(events[2]?.episodeId).toBe(episode?.id);
  });
  it("caps the stream prompt at STREAM_PROMPT_MAX", async () => {
    await callHome(["UserPromptSubmit", "--scope", "global"], { session_id: "s1", prompt: "x ".repeat(3000) }, 1);
    expect(streamEvents()[0]?.prompt?.length).toBeLessThanOrEqual(STREAM_PROMPT_MAX);
  });
  it("skips episode work when the workspace has its own hook file but still writes the stream", async () => {
    mkdirSync(join(root, ".kiro", "hooks"), { recursive: true });
    writeFileSync(join(root, ".kiro", "hooks", "kiro-shorts-episodes.json"), "{}\n");
    let snapshots = 0;
    const counting: RecorderDeps = { ...deps, snapshot: () => {
      snapshots += 1;
      return null;
    } };
    const input = (argv: string[], at: number) => ({
      argv,
      stdinText: JSON.stringify({ session_id: "s1", prompt: "hi" }),
      cwd: root,
      env: {},
      startedAt: at,
      homeDir: home,
    });
    expect(await runRecorder(input(["UserPromptSubmit", "--scope", "global"], 1), counting)).toBeNull();
    expect(await runRecorder(input(["Stop", "--scope", "global"], 2), counting)).toBeNull();
    expect(existsSync(episodesDir())).toBe(false);
    expect(snapshots).toBe(0);
    const events = streamEvents();
    expect(events.map((event) => event.trigger)).toEqual(["UserPromptSubmit", "Stop"]);
    expect(events[1]?.episodeId).toBeUndefined();
  });
  it("still writes the stream event when the episode work throws", async () => {
    // A file where the folder should be: creating .kiro/episodes/ under it fails.
    const blocked = join(root, "not-a-folder");
    writeFileSync(blocked, "x");
    const input = { argv: ["Stop", "--scope", "global"], stdinText: '{"session_id":"s1"}', cwd: blocked, env: {}, startedAt: 7, homeDir: home };
    await expect(runRecorder(input, deps)).rejects.toThrow();
    const events = streamEvents();
    expect(events.map((event) => [event.trigger, event.cwd, event.episodeId])).toEqual([["Stop", blocked, undefined]]);
  });
  it("never writes the stream for workspace scope", async () => {
    await callHome(["UserPromptSubmit"], { session_id: "s1", prompt: "hi" }, 1);
    await callHome(["Stop"], { session_id: "s1" }, 2);
    expect(episodeFiles()).toEqual(["2-s1.episode.json"]);
    expect(existsSync(join(home, ".kiro"))).toBe(false);
  });
  it("writes nothing for events of the narrator run", async () => {
    const narrator = (argv: string[], at: number) =>
      runRecorder(
        { argv, stdinText: '{"session_id":"s1","prompt":"hi"}', cwd: root, env: { KIRO_SHORTS_NARRATOR: "1" }, startedAt: at, homeDir: home },
        deps,
      );
    expect(await narrator(["UserPromptSubmit", "--scope", "global"], 1)).toBeNull();
    expect(await narrator(["Stop"], 2)).toBeNull();
    expect(readdirSync(root)).toEqual([]);
    expect(readdirSync(home)).toEqual([]);
    expect(trees).toHaveLength(2);
  });
  it("records nothing harmful for empty or invalid STDIN", async () => {
    await runRecorder({ argv: ["PostFileSave"], stdinText: "not json", cwd: root, env: {}, startedAt: 1 }, deps);
    expect(openFiles()).toEqual(["workspace-unknown.jsonl"]);
  });
});
