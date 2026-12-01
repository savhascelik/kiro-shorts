import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Story } from "../src/host/story/group-stories";
import { folderActiveAt } from "../src/host/story/open-activity";
import { RUN_IDLE_MS, STORY_IDLE_MS, isComplete, isWorthy, storyTrees } from "../src/host/story/story-status";
import { episode } from "./fixtures/story-episodes";
const tree = (n: number): string => String(n).repeat(40);
function story(kind: Story["kind"], closed: boolean, endedAt = 1_000_000): Story {
  const only = episode({ session: "s", start: endedAt - 1000, stop: endedAt, prompt: "x" });
  return { id: only.id, root: "r", kind, members: [{ episode: only, role: "turn" }], startedAt: endedAt - 1000, endedAt, closed };
}
describe("isComplete", () => {
  it("completes a closed run at once", () => {
    expect(isComplete(story("workflow-run", true), 1_000_001, 1_000_001)).toBe(true);
  });
  it("completes a session after 10 min idle only when the open files are older", () => {
    const session = story("session", false);
    const now = 1_000_000 + STORY_IDLE_MS;
    expect(isComplete(session, now - 1, null)).toBe(false);
    expect(isComplete(session, now, null)).toBe(true);
    expect(isComplete(session, now, now - STORY_IDLE_MS)).toBe(true);
    expect(isComplete(session, now, now - 60_000)).toBe(false);
  });
  it("waits 30 min for a run without its notification", () => {
    const run = story("workflow-run", false);
    expect(isComplete(run, 1_000_000 + STORY_IDLE_MS, null)).toBe(false);
    expect(isComplete(run, 1_000_000 + RUN_IDLE_MS, null)).toBe(true);
  });
});
describe("isWorthy", () => {
  it("needs 8 changed lines for one file, or two files", () => {
    expect(isWorthy({ files: 1, added: 4, removed: 3 }, 1)).toBe(false);
    expect(isWorthy({ files: 1, added: 5, removed: 3 }, 1)).toBe(true);
    expect(isWorthy({ files: 2, added: 1, removed: 0 }, 2)).toBe(true);
    expect(isWorthy({ files: 0, added: 0, removed: 0 }, 3)).toBe(false);
  });
  it("needs two changed paths without git", () => {
    expect(isWorthy(null, 1)).toBe(false);
    expect(isWorthy(null, 2)).toBe(true);
  });
});
describe("storyTrees", () => {
  it("runs from the first member's treeStart to the last-stopped member's treeEnd", () => {
    const a = episode({ session: "a", start: 10, stop: 500, prompt: "a", treeStart: tree(1), treeEnd: tree(2) });
    const b = episode({ session: "b", start: 20, stop: 100, prompt: "b", treeStart: tree(3), treeEnd: tree(4) });
    const c = episode({ session: "c", start: 5, stop: 50, prompt: "c", treeStart: null, treeEnd: null });
    const s: Story = { ...story("workflow-run", false), members: [c, a, b].map((item) => ({ episode: item, role: "step" })) };
    expect(storyTrees(s)).toEqual({ from: tree(1), to: tree(2) });
    expect(storyTrees({ ...s, members: [{ episode: c, role: "step" }] })).toBeNull();
  });
});
describe("folderActiveAt", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "ks-open-"));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  it("returns the newest open episode file mtime, or null", () => {
    expect(folderActiveAt(root)).toBeNull();
    const open = join(root, ".kiro", "episodes", "open");
    mkdirSync(open, { recursive: true });
    expect(folderActiveAt(root)).toBeNull();
    for (const [name, seconds] of [["workspace-a.jsonl", 1000], ["global-b.jsonl", 3000], ["notes.txt", 9000]] as const) {
      writeFileSync(join(open, name), "{}\n");
      utimesSync(join(open, name), seconds, seconds);
    }
    expect(folderActiveAt(root)).toBe(3_000_000);
  });
  it("never throws for a file where the folder should be", () => {
    writeFileSync(join(root, ".kiro"), "x");
    expect(folderActiveAt(root)).toBeNull();
  });
});
