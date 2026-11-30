/**
 * Reads this repository's raw inputs in Node: the newest commits with
 * `git log -p`, and the `.kiro/` specs, steering, hooks, and agents files of
 * the working tree. Shared by the showcase export and the web-studio
 * Self_Feed build plugin, so both see exactly the same input.
 *
 * Deterministic for a given HEAD and working tree: files are read in sorted
 * order and no clock or randomness is used. Content is raw here; it is
 * redacted by core-parser in `repo-feed.ts` before anything is written.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { KiroFile } from "@kiro-shorts/core-parser";

/** Commits read from the repository history. */
export const MAX_REPO_COMMITS = 20;

/** `.kiro/` folders that hold Kiro artifacts. */
const KIRO_DIRS = ["specs", "steering", "hooks", "agents"] as const;

/** Kiro files larger than this are skipped. */
const MAX_KIRO_FILE_BYTES = 512 * 1024;

/**
 * Paths left out of the history: generated, noisy, or huge, including the
 * showcase output itself so a new showcase never narrates the previous one.
 */
export const EXCLUDED_PATHSPECS: readonly string[] = Object.freeze([
  ":(exclude)pnpm-lock.yaml",
  ":(glob,exclude)**/dist/**",
  ":(glob,exclude)showcase/**",
  ":(glob,exclude)apps/web-studio/src/showcase/**",
  ":(glob,exclude)apps/web-studio/public/showcase/**",
]);

function git(cwd: string, args: readonly string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
    windowsHide: true,
  });
}

/** The repository's top-level folder, from any folder inside it. */
export function repoRoot(fromDir: string): string {
  return git(fromDir, ["rev-parse", "--show-toplevel"]).trim();
}

/** `git log -p` text of the newest commits, in the format `parseGitLog` reads. */
export function readGitLog(root: string): string {
  return git(root, [
    "-c",
    "core.quotepath=off",
    "log",
    "-p",
    "-n",
    String(MAX_REPO_COMMITS),
    "--no-color",
    "--no-ext-diff",
    "--no-textconv",
    "--no-merges",
    "--format=medium",
    "--",
    ".",
    ...EXCLUDED_PATHSPECS,
  ]);
}

/** Every file under `dir`, as paths relative to `root` with `/` separators, sorted. */
function listFiles(root: string, dir: string): string[] {
  let entries;
  try {
    entries = readdirSync(join(root, dir), { withFileTypes: true });
  } catch {
    return [];
  }
  const paths: string[] = [];
  for (const entry of entries) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      paths.push(...listFiles(root, path));
    } else if (entry.isFile()) {
      paths.push(path);
    }
  }
  return paths.sort();
}

/** The `.kiro/` artifacts of the working tree, as Kiro_Files. */
export function readKiroFiles(root: string): KiroFile[] {
  const files: KiroFile[] = [];
  for (const dir of KIRO_DIRS) {
    for (const path of listFiles(root, `.kiro/${dir}`)) {
      const absolute = join(root, path);
      if (statSync(absolute).size > MAX_KIRO_FILE_BYTES) {
        continue;
      }
      files.push({ path, content: readFileSync(absolute, "utf8") });
    }
  }
  return files;
}
