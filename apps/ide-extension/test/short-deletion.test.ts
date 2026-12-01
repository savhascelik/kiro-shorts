// Delete and Undo over a real ShortStore and MarkStore in a temp global
// storage, next to a temp workspace that must stay byte-identical.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MAX_HIDDEN, MarkStore } from "../src/host/channel/mark-store";
import { ShortDeletion, UNDO_KEEP_MS } from "../src/host/channel/short-deletion";
import { ShortStore } from "../src/host/narrator/short-store";
import { recordOf } from "./fixtures/stored-short";
import { STORYBOARD } from "./webview/story-fixtures";
const ID = STORYBOARD.storyId;
let root: string;
let workspace: string;
let storage: string;
let store: ShortStore;
let hidden: MarkStore;
let forgotten: string[];
let now: number;
let deletion: ShortDeletion;
/** Every file under `dir` with its bytes, relative paths sorted. */
function snapshot(dir: string): [string, string][] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry): [string, string] => {
      const path = join(entry.parentPath, entry.name);
      return [path.slice(dir.length), readFileSync(path).toString("base64")];
    })
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ks-delete-"));
  workspace = join(root, "work");
  storage = join(root, "globalStorage");
  mkdirSync(join(workspace, ".kiro", "episodes"), { recursive: true });
  mkdirSync(join(workspace, "src"), { recursive: true });
  writeFileSync(join(workspace, ".kiro", "episodes", "100-s1.episode.json"), JSON.stringify({ v: 1, id: "100-s1" }));
  writeFileSync(join(workspace, "src", "a.ts"), "export const a = 1;\n");
  store = new ShortStore(join(storage, "stories"));
  hidden = new MarkStore(join(storage, "channel"), "hidden.json", MAX_HIDDEN);
  forgotten = [];
  now = 1000;
  deletion = new ShortDeletion({ store, hidden, forget: (id) => forgotten.push(id), now: () => now });
  store.put(recordOf(STORYBOARD));
  store.put(recordOf({ ...STORYBOARD, storyId: "200-s2" }));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));
describe("ShortDeletion", () => {
  it("removes only the story's cache file, hides the story and leaves the workspace byte-identical", () => {
    const before = snapshot(workspace);
    expect(deletion.delete(ID)).toBe(true);
    expect(snapshot(workspace)).toEqual(before);
    expect(readdirSync(join(storage, "stories"))).toEqual(["200-s2.json"]);
    expect(store.snapshot(ID)).toBeNull();
    expect(hidden.ids()).toEqual(new Set([ID]));
    expect(forgotten).toEqual([ID]);
  });
  it("restores the file and unhides the story on Undo within the keep time", () => {
    const text = readFileSync(join(storage, "stories", `${ID}.json`), "utf8");
    deletion.delete(ID);
    now += UNDO_KEEP_MS - 1;
    expect(deletion.undo(ID)).toBe(true);
    expect(readFileSync(join(storage, "stories", `${ID}.json`), "utf8")).toBe(text);
    expect(hidden.ids()).toEqual(new Set());
    expect(forgotten).toEqual([ID, ID]);
    expect(deletion.undo(ID)).toBe(false);
  });
  it("keeps the story hidden when Undo comes too late", () => {
    deletion.delete(ID);
    now += UNDO_KEEP_MS;
    expect(deletion.undo(ID)).toBe(false);
    expect(store.snapshot(ID)).toBeNull();
    expect(hidden.ids()).toEqual(new Set([ID]));
  });
  it("hides a story without a cache file, and Undo only unhides it", () => {
    expect(deletion.delete("no-file")).toBe(true);
    expect(hidden.ids().has("no-file")).toBe(true);
    expect(deletion.undo("no-file")).toBe(true);
    expect(hidden.ids().has("no-file")).toBe(false);
  });
  it("changes nothing when the hidden mark cannot be written", () => {
    writeFileSync(join(root, "blocked"), "x");
    const failing = new ShortDeletion({ store, hidden: new MarkStore(join(root, "blocked"), "hidden.json", MAX_HIDDEN), forget: (id) => forgotten.push(id), now: () => now });
    expect(failing.delete(ID)).toBe(false);
    expect(store.snapshot(ID)?.storyboard.storyId).toBe(ID);
    expect(forgotten).toEqual([]);
  });
});
describe("ShortStore take and restore", () => {
  it("takes the raw text once and restores only a short of the same story", () => {
    const text = store.take(ID);
    expect(text).not.toBeNull();
    expect(store.take(ID)).toBeNull();
    expect(store.restore("200-s2", text ?? "")).toBe(false);
    expect(store.restore(ID, "{ not json")).toBe(false);
    expect(store.restore(ID, text ?? "")).toBe(true);
    expect(store.snapshot(ID)).toEqual(recordOf(STORYBOARD));
    expect(readdirSync(join(storage, "stories")).some((name) => name.endsWith(".tmp"))).toBe(false);
  });
});
