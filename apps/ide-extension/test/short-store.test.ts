import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MAX_STORED_SHORTS, ShortStore } from "../src/host/narrator/short-store";
import type { Storyboard } from "../src/shared/storyboard";
import { recordOf } from "./fixtures/stored-short";
import { SCENE } from "./webview/story-fixtures";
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
const record = (storyId: string) => recordOf(board(storyId));
let root: string;
let dir: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ks-shorts-"));
  dir = join(root, "stories");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));
describe("ShortStore", () => {
  it("round-trips a v2 record and creates its folder", () => {
    const store = new ShortStore(dir);
    expect(store.get("1796112360117-sess_a")).toBeNull();
    const stored = recordOf(board("1796112360117-sess_a"), { scene: SCENE, savedAt: 5000 });
    expect(store.put(stored)).toBe(true);
    expect(store.snapshot("1796112360117-sess_a")).toEqual(stored);
    expect(store.get("1796112360117-sess_a")).toEqual(board("1796112360117-sess_a"));
    expect(readdirSync(dir)).toEqual(["1796112360117-sess_a.json"]);
    expect(JSON.parse(readFileSync(join(dir, "1796112360117-sess_a.json"), "utf8")).v).toBe(2);
  });
  it("still loads a v0.2 storyboard file through get, but never as a snapshot", () => {
    const store = new ShortStore(dir);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "old.json"), JSON.stringify(board("old")));
    expect(store.get("old")).toEqual(board("old"));
    expect(store.snapshot("old")).toBeNull();
  });
  it("returns null for invalid files and for another story's file", () => {
    const store = new ShortStore(dir);
    store.put(record("a"));
    writeFileSync(join(dir, "b.json"), "{ not json");
    writeFileSync(join(dir, "c.json"), JSON.stringify({ ...board("c"), v: 2 }));
    writeFileSync(join(dir, "d_e.json"), JSON.stringify(record("d_e")));
    writeFileSync(join(dir, "f.json"), JSON.stringify({ ...record("f"), script: {} }));
    expect(store.get("b")).toBeNull();
    expect(store.get("c")).toBeNull();
    expect(store.get("d/e")).toBeNull();
    expect(store.get("f")).toBeNull();
    expect(store.get("a")?.storyId).toBe("a");
  });
  it("lists the storyboards of both formats, and the v2 records alone", () => {
    const store = new ShortStore(dir);
    expect(store.all()).toEqual([]);
    expect(store.snapshots()).toEqual([]);
    store.put(record("a"));
    store.put(record("b"));
    writeFileSync(join(dir, "c.json"), "{ not json");
    writeFileSync(join(dir, "v1.json"), JSON.stringify(board("v1")));
    expect(store.all().map((entry) => entry.storyId).sort()).toEqual(["a", "b", "v1"]);
    expect(store.snapshots().map((entry) => entry.storyboard.storyId).sort()).toEqual(["a", "b"]);
  });
  it(`keeps at most ${MAX_STORED_SHORTS} files, removing the oldest`, () => {
    const store = new ShortStore(dir);
    store.put(record("first"));
    const old = new Date(Date.now() - 86_400_000);
    utimesSync(join(dir, "first.json"), old, old);
    const older = new Date(Date.now() - 3_600_000);
    for (let i = 0; i < MAX_STORED_SHORTS; i++) {
      writeFileSync(join(dir, `s${i}.json`), JSON.stringify(i % 2 === 0 ? board(`s${i}`) : record(`s${i}`)));
      utimesSync(join(dir, `s${i}.json`), older, older);
    }
    store.put(record("newest"));
    const files = readdirSync(dir);
    expect(files).toHaveLength(MAX_STORED_SHORTS);
    expect(files).not.toContain("first.json");
    expect(files).toContain("newest.json");
    expect(files.some((name) => name.endsWith(".tmp"))).toBe(false);
  });
  it("removes free template boards of both formats before older AI and attempted boards", () => {
    const store = new ShortStore(dir);
    mkdirSync(dir, { recursive: true });
    const oldest = new Date(Date.now() - 86_400_000);
    const paid = [
      recordOf({ ...board("ai"), source: "ai", model: "auto", fallbackReason: null }),
      { ...board("tried"), fallbackReason: "timeout" as const },
    ];
    for (const entry of paid) {
      const id = "storyboard" in entry ? entry.storyboard.storyId : entry.storyId;
      writeFileSync(join(dir, `${id}.json`), JSON.stringify(entry));
      utimesSync(join(dir, `${id}.json`), oldest, oldest);
    }
    const older = new Date(Date.now() - 3_600_000);
    for (let i = 0; i < MAX_STORED_SHORTS - 1; i++) {
      const free = i % 2 === 0 ? record(`s${i}`) : { ...board(`s${i}`), fallbackReason: "restricted" as const };
      writeFileSync(join(dir, `s${i}.json`), JSON.stringify(free));
      utimesSync(join(dir, `s${i}.json`), older, older);
    }
    store.put(record("newest"));
    const files = readdirSync(dir);
    expect(files).toHaveLength(MAX_STORED_SHORTS);
    expect(files).toEqual(expect.arrayContaining(["ai.json", "tried.json", "newest.json"]));
  });
});
