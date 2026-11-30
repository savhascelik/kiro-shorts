// EpisodeWatcher with the vscode stub: fake watcher events and real files in a
// temp folder (also seen by the node:fs fallback).
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EpisodeWatcher } from "../src/host/episode-watcher";
import { buildEpisode, type Episode } from "../src/shared/episode";
import { Uri, fileWatchers, resetStub, workspace, workspaceFolderChanges } from "./vscode-stub";

let folder: string;
let watcher: EpisodeWatcher;
let delivered: string[];

function writeEpisode(at: number, sessionId: string, root = folder): { episode: Episode; uri: Uri } {
  const episode = buildEpisode([], { at, scope: "workspace", sessionId }, at + 50, [], null);
  const path = join(root, ".kiro", "episodes", `${episode.id}.episode.json`);
  writeFileSync(path, `${JSON.stringify(episode)}\n`, "utf8");
  return { episode, uri: Uri.file(path) };
}
const fireCreated = (uri: Uri, index = 0): void => fileWatchers[index]?.created.fire(uri);
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 150));
function tempFolder(prefix: string): string {
  // Long-form path: libuv aborts on Windows when fs.watch gets an 8.3 short path (C:\Users\ABCDEF~1\...).
  const path = realpathSync.native(mkdtempSync(join(tmpdir(), prefix)));
  mkdirSync(join(path, ".kiro", "episodes"), { recursive: true });
  return path;
}

beforeEach(() => {
  resetStub();
  folder = tempFolder("ks-watch-");
  workspace.workspaceFolders = [{ uri: Uri.file(folder), name: "ws", index: 0 }];
  vi.spyOn(workspace.fs, "readFile").mockImplementation(async (uri: Uri) => readFileSync(uri.fsPath));
  watcher = new EpisodeWatcher();
  delivered = [];
  watcher.onEpisode((episode) => delivered.push(episode.id));
  watcher.start();
});
afterEach(() => {
  watcher.dispose();
  vi.restoreAllMocks();
  rmSync(folder, { recursive: true, force: true });
});

describe("EpisodeWatcher", () => {
  it("reports an episode seen by both sources once", async () => {
    const { episode, uri } = writeEpisode(1000, "s1");
    fireCreated(uri);
    fireCreated(uri);
    fileWatchers[0]?.changed.fire(uri);
    await vi.waitFor(() => expect(delivered).toEqual([episode.id]));
    await settle();
    expect(delivered).toEqual([episode.id]);
    expect(watcher.episodes().map((e) => e.id)).toEqual([episode.id]);
  });

  it("lists episodes newest first and knows the folder of each", async () => {
    const older = writeEpisode(2000, "s2");
    const newer = writeEpisode(3000, "s3");
    // The node:fs fallback may report either file first; the list order must not depend on it.
    fireCreated(newer.uri);
    fireCreated(older.uri);
    await vi.waitFor(() => expect(delivered).toHaveLength(2));
    expect(watcher.episodes().map((e) => e.id)).toEqual([newer.episode.id, older.episode.id]);
    expect(watcher.rootOf(older.episode.id)).toBe(folder);
    expect(watcher.rootOf("missing")).toBeUndefined();
  });

  it("ignores files that are not episodes", async () => {
    const path = join(folder, ".kiro", "episodes", "broken.episode.json");
    writeFileSync(path, "{ not json", "utf8");
    fireCreated(Uri.file(path));
    await settle();
    expect(delivered).toEqual([]);
    expect(watcher.episodes()).toEqual([]);
  });

  it("starts watching a folder added to the workspace", async () => {
    const added = tempFolder("ks-watch-added-");
    try {
      workspaceFolderChanges.fire({ added: [{ uri: Uri.file(added), name: "added", index: 1 }], removed: [] });
      expect(fileWatchers).toHaveLength(2);
      const { episode, uri } = writeEpisode(4000, "s4", added);
      fireCreated(uri, 1);
      await vi.waitFor(() => expect(delivered).toContain(episode.id));
      expect(watcher.rootOf(episode.id)).toBe(added);
    } finally {
      watcher.dispose();
      rmSync(added, { recursive: true, force: true });
    }
  });
});
