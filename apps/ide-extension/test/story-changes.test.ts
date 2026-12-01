import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readEpisodeDiff, readTreeNumstat } from "../src/host/episode-diff";
import { buildStoryChanges } from "../src/host/story/story-changes";
import { snapshotTree } from "../src/recorder/tree-snapshot";
import { isStoryFile } from "../src/shared/story";
import { createTempRepo } from "./temp-git";
const TOKEN = "ghp_0123456789abcdefghijklmnopqrstuvwxyzAB";
const lines = (count: number, edit?: { line: number; text: string }): string =>
  Array.from({ length: count }, (_, i) => (edit?.line === i + 1 ? edit.text : `export const v${i + 1} = ${i + 1};`))
    .join("\n")
    .concat("\n");
let repo: ReturnType<typeof createTempRepo>;
beforeEach(() => {
  repo = createTempRepo("ks-story-");
});
afterEach(() => rmSync(repo.root, { recursive: true, force: true }));
async function storyDiff(edit: () => void): Promise<{ diff: string; from: string; to: string }> {
  const from = snapshotTree(repo.root) ?? "";
  edit();
  const to = snapshotTree(repo.root) ?? "";
  return { diff: (await readEpisodeDiff(repo.root, from, to)) ?? "", from, to };
}
describe("buildStoryChanges", () => {
  it("lists files with counts matching numstat and keeps secrets out of the scenes", async () => {
    repo.write("src/app.ts", lines(20));
    repo.write("src/gone.ts", "export const gone = true;\n");
    const { diff, from, to } = await storyDiff(() => {
      repo.write("src/app.ts", lines(20, { line: 12, text: `export const token = "${TOKEN}";` }));
      repo.write("src/new.ts", lines(3));
      repo.write(".env", "API_KEY=abc123\n");
      rmSync(join(repo.root, "src", "gone.ts"));
    });
    expect(diff).toContain("abc123");
    const changes = buildStoryChanges(diff, "Add the token check");
    expect(changes.files).toEqual([
      { status: "A", path: "src/new.ts", line: 1, added: 3, removed: 0 },
      { status: "M", path: "src/app.ts", line: 12, added: 1, removed: 1 },
      { status: "A", path: ".env", line: null, added: 1, removed: 0 },
      { status: "D", path: "src/gone.ts", line: null, added: 0, removed: 1 },
    ]);
    expect(changes.files.every(isStoryFile)).toBe(true);
    const stats = await readTreeNumstat(repo.root, from, to);
    expect(stats).toEqual({
      files: changes.files.length,
      added: changes.files.reduce((sum, file) => sum + file.added, 0),
      removed: changes.files.reduce((sum, file) => sum + file.removed, 0),
    });
    expect(changes.scenes.length).toBeGreaterThan(0);
    expect(changes.scenes.length).toBeLessThanOrEqual(3);
    expect(changes.scenes.map((scene) => scene.path)).not.toContain(".env");
    const json = JSON.stringify(changes);
    expect(json).not.toContain("abc123");
    expect(json).not.toContain(TOKEN);
  });
  it("shows worktree paths without the worktree folder", async () => {
    const { diff } = await storyDiff(() => repo.write(".worktrees/v0-2/apps/x.ts", lines(9)));
    expect(buildStoryChanges(diff, "Worktree change").files).toEqual([
      { status: "A", path: "apps/x.ts", line: 1, added: 9, removed: 0 },
    ]);
  });
  it("gives nothing for an empty diff", () => {
    expect(buildStoryChanges("", "Nothing")).toEqual({ files: [], scenes: [] });
  });
});
