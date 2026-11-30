// Working-tree snapshots through a throwaway git index (GIT_INDEX_FILE), so the
// user's index, HEAD and branches are never touched. Errors give null / [].
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { EpisodeChange } from "../shared/episode";
const GIT_TIMEOUT_MS = 10_000;
const TREE_HASH = /^[0-9a-f]{40,64}$/;
function git(cwd: string, args: string[], env: NodeJS.ProcessEnv): string {
  return execFileSync("git", args, {
    cwd,
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    timeout: GIT_TIMEOUT_MS,
    windowsHide: true,
  });
}
/**
 * Copies the repository's index into `indexFile`, so `git add` reuses its
 * stat data and hashes only changed files. Without a copy (no index yet, or
 * any error) git starts from an empty index and hashes every file.
 */
function seedIndex(cwd: string, indexFile: string): void {
  try {
    const path = resolve(cwd, git(cwd, ["rev-parse", "--git-path", "index"], process.env).trim());
    if (existsSync(path)) copyFileSync(path, indexFile);
  } catch {
    // At the repository root an unseeded snapshot gives the same tree hash, only slower.
  }
}
/** Tree hash of tracked + untracked, non-ignored files under `cwd`, or null. */
export function snapshotTree(cwd: string): string | null {
  const suffix = `${process.pid}-${randomBytes(6).toString("hex")}`;
  const indexFile = join(tmpdir(), `kiro-shorts-${suffix}.index`);
  const env = { ...process.env, GIT_INDEX_FILE: indexFile };
  try {
    seedIndex(cwd, indexFile);
    git(cwd, ["add", "-A", "."], env);
    const hash = git(cwd, ["write-tree"], env).trim();
    return TREE_HASH.test(hash) ? hash : null;
  } catch {
    return null;
  } finally {
    rmSync(indexFile, { force: true });
  }
}
/** Name-status changes between two tree hashes; [] on any error. */
export function diffTrees(cwd: string, from: string, to: string): EpisodeChange[] {
  try {
    const out = git(cwd, ["diff", "--name-status", "--no-renames", "-z", from, to], process.env);
    const parts = out.split("\0");
    const changes: EpisodeChange[] = [];
    for (let i = 0; i + 1 < parts.length; i += 2) {
      const status = parts[i] ?? "";
      const path = parts[i + 1] ?? "";
      if (status !== "" && path !== "") changes.push({ status, path });
    }
    return changes;
  } catch {
    return [];
  }
}
