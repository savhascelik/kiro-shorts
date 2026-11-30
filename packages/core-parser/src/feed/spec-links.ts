/**
 * Commit-to-spec linking (Requirements 21.4, 21.5).
 *
 * A commit links to the spec named `<name>` when
 * - one of its File_Diffs has an `oldPath` or `newPath` whose Normalized_Path
 *   starts with `.kiro/specs/<name>/` (case-sensitive, git path semantics), or
 * - its full message (every line, not only the first) contains `<name>` as a
 *   case-insensitive whole word. "Whole word" uses the same boundary as the
 *   Hunk scorer: not preceded or followed by a character in `[A-Za-z0-9_]`.
 *   Hyphens inside a name (`core-parser-engine`) are matched literally.
 *
 * Linking reads the File_Diffs the feed builder keeps after its defensive
 * noise drop, including binary, patch-unavailable, and hunkless ones: such a
 * File_Diff still records that the commit changed the file.
 *
 * Pure and non-throwing; inputs are never mutated.
 */
import { normalizePath } from "../paths/normalize.js";
import type { ScoredHunk } from "../diff/score.js";
import type { FileDiff } from "../diff/types.js";

/** The parts of a commit that linking reads. */
export interface LinkableCommit {
  message: string;
  files: readonly FileDiff[];
}

/** Escapes every RegExp metacharacter so `text` matches literally. */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Case-insensitive whole-word matcher for a spec name. */
function wholeWordMatcher(name: string): RegExp {
  return new RegExp(`(?<![A-Za-z0-9_])${escapeRegExp(name)}(?![A-Za-z0-9_])`, "i");
}

/** True when a File_Diff touches a path under `prefix` on either side. */
function touchesPrefix(file: FileDiff, prefix: string): boolean {
  return (
    normalizePath(file.oldPath).startsWith(prefix) ||
    normalizePath(file.newPath).startsWith(prefix)
  );
}

/**
 * For each spec name, the set of commit input indices linked to it
 * (Requirement 21.5). An empty name links to nothing.
 */
export function linkCommitsToSpecs(
  commits: readonly LinkableCommit[],
  specNames: readonly string[],
): Map<string, Set<number>> {
  const links = new Map<string, Set<number>>();
  for (const name of specNames) {
    const linked = new Set<number>();
    links.set(name, linked);
    if (name === "") continue;
    const prefix = `.kiro/specs/${name}/`;
    const matcher = wholeWordMatcher(name);
    commits.forEach((commit, index) => {
      if (commit.files.some((file) => touchesPrefix(file, prefix)) || matcher.test(commit.message)) {
        linked.add(index);
      }
    });
  }
  return links;
}

/**
 * The top-ranked hunk of the linked commits: the first entry of `ranked`
 * whose commit index is linked (Requirement 21.4). Every category counts,
 * since the requirement names no exception. `undefined` when none exists.
 */
export function topLinkedHunk(
  ranked: readonly ScoredHunk[],
  linked: ReadonlySet<number>,
): ScoredHunk | undefined {
  if (linked.size === 0) return undefined;
  return ranked.find((scored) => linked.has(scored.commitIndex));
}
