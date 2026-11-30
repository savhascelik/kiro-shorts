/**
 * Shared diff model types (Requirements 7, 8, 9).
 *
 * Every `diff/` module imports its model types from here so the parser,
 * git-log splitter, printer, and scorer agree on one shape.
 */

import type { ParseIssue } from "../util/result.js";

/** Change status of one File_Diff (Requirement 7.3–7.5). */
export type FileStatus = "added" | "deleted" | "modified" | "renamed";

/** Kind of a Hunk_Line: `context` (` `), `add` (`+`), or `delete` (`-`). */
export type LineKind = "context" | "add" | "delete";

/**
 * One line of a Hunk, without its prefix character.
 *
 * `noNewlineAtEof` is present (and `true`) only when the line was followed by
 * a `\ No newline at end of file` marker (Requirement 7.9). It is omitted,
 * never set to `false`, so parsed and printed models stay deeply equal.
 */
export interface HunkLine {
  kind: LineKind;
  text: string;
  noNewlineAtEof?: boolean;
}

/**
 * One `@@ -oldStart,oldCount +newStart,newCount @@ heading` block.
 *
 * `heading` is the text after the second `@@` with exactly one leading space
 * removed when present (`@@ -1 +1 @@ foo` ⇒ `"foo"`; `@@ -1 +1 @@` ⇒ `""`).
 * A printer mirrors this by emitting `" " + heading` only when `heading` is
 * non-empty.
 */
export interface Hunk {
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  heading: string;
  lines: HunkLine[];
}

/** Parsed changes to one file (one `diff --git` section). */
export interface FileDiff {
  oldPath: string;
  newPath: string;
  status: FileStatus;
  isBinary: boolean;
  patchUnavailable: boolean;
  hunks: Hunk[];
}

/** One commit from `git log -p` output (Requirement 8). */
export interface ParsedCommit {
  sha: string;
  parentShas: string[];
  authorName: string;
  authorEmail: string;
  /** Raw date string as given, trimmed; never parsed (Requirement 8.6). */
  authorDate: string;
  message: string;
  files: FileDiff[];
}

/** Result of `parseUnifiedDiff` (Requirement 7). */
export interface DiffParseResult {
  files: FileDiff[];
  issues: ParseIssue[];
}

/** Result of `parseGitLog` (Requirement 8). */
export interface GitLogParseResult {
  commits: ParsedCommit[];
  issues: ParseIssue[];
}
