import { mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MAX_STORED_SHORTS, ShortStore } from "../src/host/narrator/short-store";
import type { Storyboard } from "../src/shared/storyboard";
const board = (storyId: string): Storyboard => ({
  v: 1,
  storyId,
  memberIds: [storyId],
  source: "template",
  model: null,
  title: "Kiro session",
  language: "en",
  persona: "ghost",
  mood: "calm",
  beats: [
    { kind: "hook", narration: "A whisper." },
    { kind: "work", narration: "One prompt changed 1 file." },
    { kind: "result", narration: "The repository remembers." },
  ],
  codeMoment: null,
  fallbackReason: "no-ai",
});
let root: string;
let dir: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ks-shorts-"));
  dir = join(root, "stories");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));
describe("ShortStore", () => {
  it("round-trips a storyboard and creates its folder", () => {
    const store = new ShortStore(dir);
    expect(store.get("1796112360117-sess_a")).toBeNull();
    expect(store.put(board("1796112360117-sess_a"))).toBe(true);
    expect(store.get("1796112360117-sess_a")).toEqual(board("1796112360117-sess_a"));
    expect(readdirSync(dir)).toEqual(["1796112360117-sess_a.json"]);
  });
  it("returns null for invalid files and for another story's file", () => {
    const store = new ShortStore(dir);
    store.put(board("a"));
    writeFileSync(join(dir, "b.json"), "{ not json");
    writeFileSync(join(dir, "c.json"), JSON.stringify({ ...board("c"), v: 2 }));
    writeFileSync(join(dir, "d_e.json"), JSON.stringify(board("d_e")));
    expect(store.get("b")).toBeNull();
    expect(store.get("c")).toBeNull();
    expect(store.get("d/e")).toBeNull();
    expect(store.get("a")?.storyId).toBe("a");
  });
  it("lists every valid stored storyboard", () => {
    const store = new ShortStore(dir);
    expect(store.all()).toEqual([]);
    store.put(board("a"));
    store.put(board("b"));
    writeFileSync(join(dir, "c.json"), "{ not json");
    expect(store.all().map((entry) => entry.storyId).sort()).toEqual(["a", "b"]);
  });
  it(`keeps at most ${MAX_STORED_SHORTS} files, removing the oldest`, () => {
    const store = new ShortStore(dir);
    store.put(board("first"));
    const old = new Date(Date.now() - 86_400_000);
    utimesSync(join(dir, "first.json"), old, old);
    const older = new Date(Date.now() - 3_600_000);
    for (let i = 0; i < MAX_STORED_SHORTS; i++) {
      writeFileSync(join(dir, `s${i}.json`), JSON.stringify(board(`s${i}`)));
      utimesSync(join(dir, `s${i}.json`), older, older);
    }
    store.put(board("newest"));
    const files = readdirSync(dir);
    expect(files).toHaveLength(MAX_STORED_SHORTS);
    expect(files).not.toContain("first.json");
    expect(files).toContain("newest.json");
    expect(files.some((name) => name.endsWith(".tmp"))).toBe(false);
  });
  it("removes free template boards before older AI and attempted boards", () => {
    const store = new ShortStore(dir);
    mkdirSync(dir, { recursive: true });
    const oldest = new Date(Date.now() - 86_400_000);
    const paid: Storyboard[] = [
      { ...board("ai"), source: "ai", model: "auto", fallbackReason: null },
      { ...board("tried"), fallbackReason: "timeout" },
    ];
    for (const entry of paid) {
      writeFileSync(join(dir, `${entry.storyId}.json`), JSON.stringify(entry));
      utimesSync(join(dir, `${entry.storyId}.json`), oldest, oldest);
    }
    const older = new Date(Date.now() - 3_600_000);
    for (let i = 0; i < MAX_STORED_SHORTS - 1; i++) {
      const free = i % 2 === 0 ? board(`s${i}`) : { ...board(`s${i}`), fallbackReason: "restricted" as const };
      writeFileSync(join(dir, `s${i}.json`), JSON.stringify(free));
      utimesSync(join(dir, `s${i}.json`), older, older);
    }
    store.put(board("newest"));
    const files = readdirSync(dir);
    expect(files).toHaveLength(MAX_STORED_SHORTS);
    expect(files).toEqual(expect.arrayContaining(["ai.json", "tried.json", "newest.json"]));
  });
});
