import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MAX_WATCHED, WatchedStore } from "../src/host/channel/watched-store";
let root: string;
let dir: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ks-watched-"));
  dir = join(root, "channel");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));
describe("WatchedStore", () => {
  it("starts empty, marks ids and keeps them across instances", () => {
    const first = new WatchedStore(dir);
    expect(first.ids()).toEqual(new Set());
    expect(first.mark("100-s1", 1000)).toBe(true);
    expect(first.mark("200-s2", 2000)).toBe(true);
    expect(new WatchedStore(dir).ids()).toEqual(new Set(["100-s1", "200-s2"]));
    expect(JSON.parse(readFileSync(join(dir, "watched.json"), "utf8"))).toEqual({ v: 1, ids: { "100-s1": 1000, "200-s2": 2000 } });
    expect(readdirSync(dir)).toEqual(["watched.json"]);
  });
  it("treats an unreadable or foreign file as empty and replaces it on the next mark", () => {
    mkdirSync(dir, { recursive: true });
    const store = new WatchedStore(dir);
    for (const text of ["{ not json", JSON.stringify({ v: 2, ids: {} }), JSON.stringify({ v: 1, ids: { a: "x" } })]) {
      writeFileSync(join(dir, "watched.json"), text);
      expect(store.ids()).toEqual(new Set());
    }
    store.mark("a", 5);
    expect(store.ids()).toEqual(new Set(["a"]));
  });
  it(`keeps the newest ${MAX_WATCHED} ids`, () => {
    mkdirSync(dir, { recursive: true });
    const ids = Object.fromEntries(Array.from({ length: MAX_WATCHED }, (_, i) => [`s${i}`, 1000 + i]));
    writeFileSync(join(dir, "watched.json"), JSON.stringify({ v: 1, ids }));
    const store = new WatchedStore(dir);
    store.mark("newest", 999_999);
    const kept = store.ids();
    expect(kept.size).toBe(MAX_WATCHED);
    expect(kept.has("newest")).toBe(true);
    expect(kept.has("s0")).toBe(false);
    expect(kept.has("s1")).toBe(true);
  });
});
