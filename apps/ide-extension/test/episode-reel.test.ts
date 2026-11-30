import { rmSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readEpisodeDiff } from "../src/host/episode-diff";
import { buildEpisodeReel } from "../src/host/episode-reel";
import { redactEpisodeForUi } from "../src/host/redact-episode";
import { diffTrees, snapshotTree } from "../src/recorder/tree-snapshot";
import { buildEpisode, type Episode } from "../src/shared/episode";
import { isEpisodeReel } from "../src/shared/episode-reel";
import { createTempRepo } from "./temp-git";

const TOKEN = "ghp_0123456789abcdefghijklmnopqrstuvwxyzAB";
const lines = (count: number, edit?: { line: number; text: string }): string =>
  Array.from({ length: count }, (_, i) => (edit?.line === i + 1 ? edit.text : `export const v${i + 1} = ${i + 1};`))
    .join("\n")
    .concat("\n");

let repo: ReturnType<typeof createTempRepo>;
beforeEach(() => {
  repo = createTempRepo("ks-reel-");
});
afterEach(() => rmSync(repo.root, { recursive: true, force: true }));

/** Snapshot, run `edit`, snapshot again, and build the redacted UI episode. */
function recordEpisode(edit: () => void): Episode {
  const treeStart = snapshotTree(repo.root);
  edit();
  const treeEnd = snapshotTree(repo.root);
  const changes = diffTrees(repo.root, treeStart ?? "", treeEnd ?? "");
  const events = [{ v: 1 as const, at: 1, trigger: "UserPromptSubmit", scope: "workspace" as const, sessionId: "s1", prompt: "Change v12", tree: treeStart }];
  return redactEpisodeForUi(buildEpisode(events, { at: 2, scope: "workspace", sessionId: "s1" }, 3, changes, treeEnd));
}

describe("buildEpisodeReel", () => {
  it("builds code scenes and changed-file lines from a real episode, with secrets masked", async () => {
    repo.write("src/app.ts", lines(20));
    repo.write("src/gone.ts", "export const gone = true;\n");
    const episode = recordEpisode(() => {
      repo.write("src/app.ts", lines(20, { line: 12, text: `export const token = "${TOKEN}";` }));
      repo.write(".env", "API_KEY=abc123\n");
      rmSync(`${repo.root}/src/gone.ts`);
    });
    const diff = await readEpisodeDiff(repo.root, episode.treeStart ?? "", episode.treeEnd ?? "");
    expect(diff).toContain("abc123");
    const reel = buildEpisodeReel(episode, diff ?? "");
    expect(isEpisodeReel(reel)).toBe(true);
    // .env is a Noisy_File: no scene, no line, but its counts.
    expect(reel.scenes.map((scene) => [scene.kind, scene.path])).toEqual([
      ["code", "src/app.ts"],
      ["code", "src/gone.ts"],
    ]);
    const json = JSON.stringify(reel);
    expect(json).not.toContain("abc123");
    expect(json).not.toContain(TOKEN);
    expect(reel.files).toEqual([
      { status: "A", path: ".env", line: null, added: 1, removed: 0 },
      { status: "M", path: "src/app.ts", line: 12, added: 1, removed: 1 },
      { status: "D", path: "src/gone.ts", line: null, added: 0, removed: 1 },
    ]);
  });

  it("caps the reel at three code scenes, one per file first", async () => {
    for (const name of ["a", "b", "c", "d"]) repo.write(`src/${name}.ts`, lines(5));
    const episode = recordEpisode(() => {
      for (const name of ["a", "b", "c", "d"]) repo.write(`src/${name}.ts`, lines(5, { line: 3, text: `export function ${name}() { return 1; }` }));
    });
    const reel = buildEpisodeReel(episode, (await readEpisodeDiff(repo.root, episode.treeStart ?? "", episode.treeEnd ?? "")) ?? "");
    expect(reel.scenes).toHaveLength(3);
    expect(new Set(reel.scenes.map((scene) => scene.path)).size).toBe(3);
    expect(reel.files.map((file) => file.line)).toEqual([3, 3, 3, 3]);
  });

  it("gives no scenes and no lines for an empty diff", () => {
    const episode = buildEpisode([], { at: 2, scope: "workspace", sessionId: "s1" }, 3, [{ status: "M", path: "x.ts" }], null);
    expect(buildEpisodeReel(episode, "")).toEqual({
      scenes: [],
      files: [{ status: "M", path: "x.ts", line: null, added: 0, removed: 0 }],
    });
  });
});
