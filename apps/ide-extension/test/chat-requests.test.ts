// ChatRequests against a temp folder with a fake clock, timer and tokens:
// the reply files are real files, Kiro chat itself is not involved.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CHAT_POLL_MS,
  CHAT_REQUEST_TTL_MS,
  ChatRequests,
  type ChatOutcome,
} from "../src/host/chat/chat-requests";
import { fallbackSceneScript, mergeShots } from "@kiro-shorts/scene-script";
import { ensureEpisodesDir } from "../src/recorder/episode-store";
import { isStoryboard } from "../src/shared/storyboard";
import { AI_REPLY } from "./fixtures/story-diff";
import { sessionDigest } from "./fixtures/narrator-story";
let base: string;
let clock: number;
let tokens: string[];
let timers: { ms: number; disposed: boolean }[];
let results: { storyId: string; memberIds: readonly string[]; outcome: ChatOutcome }[];
let roots: string[];
function requests(): ChatRequests {
  const chat = new ChatRequests({
    roots: () => roots,
    token: () => tokens.shift() ?? "ffffffffffffffff",
    now: () => clock,
    timer: (_callback, ms) => {
      const timer = { ms, disposed: false };
      timers.push(timer);
      return { dispose: () => void (timer.disposed = true) };
    },
    readFile: (path) => readFileSync(path),
    exists: existsSync,
    remove: (path) => rmSync(path, { force: true }),
    ensureDir: (root) => void mkdirSync(join(ensureEpisodesDir(root), "narrations"), { recursive: true }),
  });
  chat.onResult((storyId, memberIds, outcome) => void results.push({ storyId, memberIds, outcome }));
  return chat;
}
const FACTS = { workflow: false, testsPassed: 0, testsFailed: 0 };
const input = {
  storyId: "s1",
  memberIds: ["m1", "m2"],
  hunkCount: 1,
  language: "en" as const,
  digest: sessionDigest(),
  animated: false,
  facts: FACTS,
};
const BEATS = ["hook", "work", "result"] as const;
const SHOTS = fallbackSceneScript({ seed: "own", narrator: "ghost", mood: "calm", beats: [...BEATS], ...FACTS }).shots;
const replyWith = (patch: (reply: Record<string, unknown>) => void): string => {
  const reply = JSON.parse(AI_REPLY) as Record<string, unknown>;
  patch(reply);
  return JSON.stringify(reply);
};
const setNarration = (text: string) => (reply: Record<string, unknown>) => {
  (reply.beats as { narration: string }[])[1]!.narration = text;
};
beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "ks-chat-"));
  clock = 1000;
  tokens = ["0123456789abcdef", "00000000000000aa", "00000000000000bb"];
  timers = [];
  results = [];
  roots = [base];
});
afterEach(() => rmSync(base, { recursive: true, force: true }));
describe("ChatRequests", () => {
  it("adopts a valid reply file once, deletes it and stops polling", () => {
    const chat = requests();
    const request = chat.create({ root: base, ...input });
    expect(request.token).toBe("0123456789abcdef");
    expect(request.relPath).toBe(".kiro/episodes/narrations/0123456789abcdef.json");
    expect(request.prompt.startsWith("<kiro_shorts_narration>")).toBe(true);
    expect(request.prompt).toContain(request.relPath);
    expect(request.prompt).not.toContain(base);
    expect(request.prompt).toContain(`${request.relPath} inside the workspace folder ${JSON.stringify(basename(base))} with your file tool.`);
    expect(readFileSync(join(base, ".kiro", "episodes", ".gitignore"), "utf8")).toBe("*\n");
    expect(timers).toEqual([{ ms: CHAT_POLL_MS, disposed: false }]);
    chat.poll();
    expect(results).toEqual([]);
    const file = join(base, request.relPath);
    writeFileSync(file, "");
    chat.poll();
    expect([results.length, existsSync(file)]).toEqual([0, true]);
    writeFileSync(file, `Here you go:\n${AI_REPLY}\n`);
    chat.poll();
    expect(results).toHaveLength(1);
    const [result] = results;
    expect(result?.storyId).toBe("s1");
    expect(result?.memberIds).toEqual(["m1", "m2"]);
    expect(result?.outcome.ok).toBe(true);
    if (result?.outcome.ok !== true) throw new Error("not adopted");
    expect(isStoryboard(result.outcome.storyboard)).toBe(true);
    expect(result.outcome.storyboard).toMatchObject({ source: "ai", model: "kiro-chat", storyId: "s1", memberIds: ["m1", "m2"] });
    expect(result.outcome.script).toBeNull();
    expect(request.prompt).not.toContain("Scenes:");
    expect(existsSync(file)).toBe(false);
    expect([chat.size, timers[0]?.disposed]).toEqual([0, true]);
    writeFileSync(file, AI_REPLY);
    chat.poll();
    expect([results.length, existsSync(file)]).toEqual([1, true]);
  });
  it("rejects an extra key, a path, a redaction marker and a too-large file, deleting each", () => {
    const chat = requests();
    const bad = [
      replyWith((reply) => void (reply.extra = 1)),
      replyWith(setNarration("It changed src/voice.ts tonight.")),
      replyWith(setNarration("The key [REDACTED] stayed hidden.")),
    ];
    const relPaths = bad.map(() => chat.create({ root: base, ...input }).relPath);
    bad.forEach((text, index) => writeFileSync(join(base, relPaths[index] ?? ""), text));
    chat.poll();
    const large = chat.create({ root: base, ...input, storyId: "s2" });
    writeFileSync(join(base, large.relPath), AI_REPLY + " ".repeat(70_000));
    chat.poll();
    const invalid = { ok: false, expired: false };
    expect(results.map((result) => result.outcome)).toEqual([invalid, invalid, invalid, invalid]);
    for (const relPath of [...relPaths, large.relPath]) expect(existsSync(join(base, relPath))).toBe(false);
  });
  it("reports an expired request once and leaves its late file and a token it never issued alone", () => {
    const chat = requests();
    const request = chat.create({ root: base, ...input });
    const stray = join(base, ".kiro", "episodes", "narrations", "ffffffffffffffff.json");
    writeFileSync(stray, AI_REPLY);
    chat.poll();
    expect([results.length, existsSync(stray)]).toEqual([0, true]);
    clock += CHAT_REQUEST_TTL_MS;
    const late = join(base, request.relPath);
    writeFileSync(late, AI_REPLY);
    chat.poll();
    chat.poll();
    expect(results).toEqual([{ storyId: "s1", memberIds: ["m1", "m2"], outcome: { ok: false, expired: true } }]);
    expect([existsSync(late), existsSync(stray), chat.size, timers[0]?.disposed]).toEqual([true, true, 0, true]);
  });
  it("finds a reply written under another workspace folder, the story folder first", () => {
    const other = mkdtempSync(join(tmpdir(), "ks-chat-other-"));
    try {
      roots = [other, base];
      const chat = requests();
      const request = chat.create({ root: base, ...input });
      mkdirSync(join(other, ".kiro", "episodes", "narrations"), { recursive: true });
      const elsewhere = join(other, request.relPath);
      writeFileSync(elsewhere, AI_REPLY);
      chat.poll();
      expect(results.map((result) => result.outcome.ok)).toEqual([true]);
      expect(existsSync(elsewhere)).toBe(false);
      const second = chat.create({ root: base, ...input, storyId: "s2" });
      writeFileSync(join(other, second.relPath), "not json");
      writeFileSync(join(base, second.relPath), AI_REPLY);
      chat.poll();
      expect(results.map((result) => result.outcome.ok)).toEqual([true, true]);
      expect([existsSync(join(base, second.relPath)), existsSync(join(other, second.relPath))]).toEqual([false, true]);
    } finally {
      rmSync(other, { recursive: true, force: true });
    }
  });
  it("asks for scenes with animated shorts on and merges the reply's shots", () => {
    const chat = requests();
    const request = chat.create({ root: base, ...input, animated: true });
    expect(request.prompt).toContain("\nScenes:\n");
    const scenes = [SHOTS[0], { ...SHOTS[1], set: "beach" }, SHOTS[2]];
    writeFileSync(join(base, request.relPath), replyWith((reply) => void (reply.scenes = scenes)));
    chat.poll();
    const outcome = results[0]?.outcome;
    if (outcome?.ok !== true) throw new Error("not adopted");
    const board = outcome.storyboard;
    const merged = mergeShots([SHOTS[0] ?? null, null, SHOTS[2] ?? null], { seed: "s1", narrator: board.persona, mood: board.mood, beats: [...BEATS], ...FACTS });
    expect(outcome.script).toEqual({ v: 1, seed: "s1", shots: [SHOTS[0], merged.shots[1], SHOTS[2]] });
  });
  it("starts one timer while requests are pending and refuses a malformed token", () => {
    const chat = requests();
    chat.create({ root: base, ...input });
    chat.create({ root: base, ...input, storyId: "s2" });
    expect([timers.length, chat.size]).toEqual([1, 2]);
    tokens = ["../../evil"];
    expect(() => chat.create({ root: base, ...input })).toThrow();
    chat.dispose();
    expect([chat.size, timers[0]?.disposed]).toEqual([0, true]);
  });
});
