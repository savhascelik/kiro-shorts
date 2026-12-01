// Unified diff between the two tree snapshots of an episode. Read-only git
// call in the episode's workspace folder; any failure gives null. Callers
// must not run it for folders of an untrusted window (Restricted Mode):
// `--no-ext-diff` and `--no-textconv` stop the folder's git config from
// running diff drivers, but on Windows a bare `git` can resolve to a
// git.exe inside the folder itself.
import { execFile } from "node:child_process";
import type { DiffStats } from "../shared/story";
export type { DiffStats } from "../shared/story";
const TREE_HASH = /^[0-9a-f]{40,64}$/;
const GIT_TIMEOUT_MS = 10_000;
const MAX_DIFF_BYTES = 8 * 1024 * 1024;
/** stdout of a read-only `git` call between two tree hashes, or null. */
function gitBetween(root: string, args: readonly string[], from: string, to: string): Promise<string | null> {
  if (!TREE_HASH.test(from) || !TREE_HASH.test(to)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      execFile(
        "git",
        [...args, from, to],
        { cwd: root, timeout: GIT_TIMEOUT_MS, maxBuffer: MAX_DIFF_BYTES, windowsHide: true, encoding: "utf8" },
        (error, stdout) => resolve(error === null ? stdout : null),
      );
    } catch {
      resolve(null);
    }
  });
}
/** `git diff` text from tree `from` to tree `to` in `root`, or null. */
export function readEpisodeDiff(root: string, from: string, to: string): Promise<string | null> {
  return gitBetween(root, ["diff", "--no-renames", "--no-color", "--no-ext-diff", "--no-textconv", "-U3"], from, to);
}
/** `git diff --numstat` totals from tree `from` to tree `to`; binary files count 0 lines. */
export async function readTreeNumstat(root: string, from: string, to: string): Promise<DiffStats | null> {
  const text = await gitBetween(root, ["diff", "--numstat", "--no-renames", "--no-ext-diff", "--no-textconv"], from, to);
  if (text === null) return null;
  const stats: DiffStats = { files: 0, added: 0, removed: 0 };
  for (const line of text.split("\n")) {
    const match = /^(\d+|-)\t(\d+|-)\t./.exec(line);
    if (match === null) continue;
    stats.files++;
    stats.added += match[1] === "-" ? 0 : Number(match[1]);
    stats.removed += match[2] === "-" ? 0 : Number(match[2]);
  }
  return stats;
}
