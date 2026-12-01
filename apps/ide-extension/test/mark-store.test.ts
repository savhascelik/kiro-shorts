import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MAX_HIDDEN, MAX_STARRED, MarkStore } from "../src/host/channel/mark-store";
let root: string;
let dir: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ks-marks-"));
  dir = join(root, "channel");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));
describe("MarkStore", () => {
  it("marks and unmarks ids in its own file", () => {
    const starred = new MarkStore(dir, "starred.json", MAX_STARRED);
    const hidden = new MarkStore(dir, "hidden.json", MAX_HIDDEN);
    expect(starred.unmark("absent")).toBe(true);
    expect(starred.mark("a", 1)).toBe(true);
    expect(starred.mark("b", 2)).toBe(true);
    expect(hidden.mark("c", 3)).toBe(true);
    expect(starred.unmark("a")).toBe(true);
    expect(new MarkStore(dir, "starred.json", MAX_STARRED).ids()).toEqual(new Set(["b"]));
    expect(hidden.ids()).toEqual(new Set(["c"]));
    expect(JSON.parse(readFileSync(join(dir, "starred.json"), "utf8"))).toEqual({ v: 1, ids: { b: 2 } });
    expect(readdirSync(dir).sort()).toEqual(["hidden.json", "starred.json"]);
  });
  it("treats an unreadable file as empty and keeps the newest `max` ids", () => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "m.json"), "{ not json");
    const store = new MarkStore(dir, "m.json", 2);
    expect(store.ids()).toEqual(new Set());
    store.mark("old", 1);
    store.mark("mid", 2);
    store.mark("new", 3);
    expect(store.ids()).toEqual(new Set(["mid", "new"]));
  });
  it("reports a failed write", () => {
    writeFileSync(join(root, "file"), "x");
    const store = new MarkStore(join(root, "file"), "m.json", 10);
    expect(store.mark("a", 1)).toBe(false);
    expect(store.ids()).toEqual(new Set());
  });
  it("has the planned caps", () => {
    expect([MAX_STARRED, MAX_HIDDEN]).toEqual([300, 1000]);
  });
});
