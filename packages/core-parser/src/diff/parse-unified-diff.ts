/**
 * Unified diff parser (Requirements 2.3, 7.1–7.6, 7.10, 7.11).
 *
 * State machine, one pass over LF-split lines:
 *
 *   SEEK_DIFF ──"diff --git"──▶ IN_HEADER ──"@@"──▶ IN_HUNK ──▶ …
 *       ▲                                              │
 *       └──────────── next "diff …" line ◀─────────────┘
 *
 * Lines before the first `diff --git` (and inside non-git `diff …` sections
 * such as `diff --cc`) are skipped. A malformed hunk drops the whole
 * File_Diff and records a `malformed-hunk` Parse_Issue (Requirement 7.10).
 *
 * Path and status model (shared with `printUnifiedDiff` for round trips,
 * Requirement 9):
 * - Paths come from `rename from`/`rename to`, else `---`/`+++`, else the
 *   `diff --git` header. All are `normalizePath`ed (Requirement 2.3).
 * - `added` (`--- /dev/null`, `new file mode`, or `Binary files /dev/null
 *   and …`) and `deleted` (`+++ /dev/null`, `deleted file mode`, or
 *   `Binary files … and /dev/null`) store the real path in both `oldPath`
 *   and `newPath`; `/dev/null` is never stored. A printer emits `/dev/null`
 *   on the missing side from `status`.
 * - `copy from`/`copy to` sections map to `added` at the copy target,
 *   matching the GitHub mapping of `copied` (Requirement 19.3).
 * - Otherwise `renamed` when rename lines are present or the two paths
 *   differ, else `modified`. So `modified` always has equal paths.
 * - `isBinary` sections have zero hunks; `patchUnavailable` is always false.
 */

import { normalizePath } from "../paths/normalize.js";
import type { ParseIssue } from "../util/result.js";
import { parseBinaryLine, parseMarkerPath, splitGitHeader } from "./diff-header.js";
import { readHunk } from "./hunk.js";
import { splitDiffLines } from "./split-lines.js";
import type { DiffParseResult, FileDiff, FileStatus, Hunk } from "./types.js";
import { unquotePath } from "./unquote-path.js";

const DIFF_GIT = "diff --git ";

/** Facts collected from one section's header lines (IN_HEADER state). */
interface SectionHeader {
  gitOld: string | null;
  gitNew: string | null;
  minus: string | null;
  plus: string | null;
  minusIsNull: boolean;
  plusIsNull: boolean;
  renameFrom: string | null;
  renameTo: string | null;
  copyTo: string | null;
  newFile: boolean;
  deletedFile: boolean;
  isBinary: boolean;
}

/** Outcome of parsing one `diff --git` section. */
type SectionResult =
  | { readonly ok: true; readonly file: FileDiff; readonly next: number }
  | { readonly ok: false; readonly issue: ParseIssue; readonly next: number };

/** True for any `diff …` line, which ends the current section. */
function isSectionStart(line: string): boolean {
  return line.startsWith("diff ");
}

/** Index of the next section start at or after `from` (or `lines.length`). */
function skipToSection(lines: readonly string[], from: number): number {
  let i = from;
  while (i < lines.length && !isSectionStart(lines[i] ?? "")) i += 1;
  return i;
}

function newHeader(gitLine: string): SectionHeader {
  const git = splitGitHeader(gitLine.slice(DIFF_GIT.length));
  return {
    gitOld: git === null ? null : git.oldPath,
    gitNew: git === null ? null : git.newPath,
    minus: null,
    plus: null,
    minusIsNull: false,
    plusIsNull: false,
    renameFrom: null,
    renameTo: null,
    copyTo: null,
    newFile: false,
    deletedFile: false,
    isBinary: false,
  };
}

/** Value after `prefix` when `line` starts with it, else `null`. */
function after(line: string, prefix: string): string | null {
  return line.startsWith(prefix) ? line.slice(prefix.length) : null;
}

/** Record one IN_HEADER line. Unknown lines (`index`, modes, similarity) are ignored. */
function applyHeaderLine(h: SectionHeader, line: string): void {
  const minus = after(line, "--- ");
  if (minus !== null) {
    const parsed = parseMarkerPath(minus, "a/");
    h.minus = parsed.path;
    h.minusIsNull = parsed.path === null;
    return;
  }
  const plus = after(line, "+++ ");
  if (plus !== null) {
    const parsed = parseMarkerPath(plus, "b/");
    h.plus = parsed.path;
    h.plusIsNull = parsed.path === null;
    return;
  }
  // `rename`/`copy` values carry no `a/`/`b/` prefix; they are only quoted.
  const renameFrom = after(line, "rename from ");
  if (renameFrom !== null) {
    h.renameFrom = unquotePath(renameFrom);
    return;
  }
  const renameTo = after(line, "rename to ");
  if (renameTo !== null) {
    h.renameTo = unquotePath(renameTo);
    return;
  }
  const copyTo = after(line, "copy to ");
  if (copyTo !== null) {
    h.copyTo = unquotePath(copyTo);
    return;
  }
  if (line.startsWith("new file mode ")) h.newFile = true;
  else if (line.startsWith("deleted file mode ")) h.deletedFile = true;
  else if (line === "GIT binary patch") h.isBinary = true;
  else {
    const binary = parseBinaryLine(line);
    if (binary === null) return;
    h.isBinary = true;
    if (binary.added) h.newFile = true;
    if (binary.deleted) h.deletedFile = true;
  }
}

/** Resolve status and Normalized_Paths from the collected header facts. */
function resolve(h: SectionHeader): { status: FileStatus; oldPath: string; newPath: string } {
  const oldPath = normalizePath(h.renameFrom ?? h.minus ?? h.gitOld ?? "");
  const newPath = normalizePath(h.renameTo ?? h.plus ?? h.gitNew ?? "");
  if (h.copyTo !== null) {
    const target = normalizePath(h.copyTo);
    return { status: "added", oldPath: target, newPath: target };
  }
  if (h.minusIsNull || h.newFile) {
    const path = newPath === "" ? oldPath : newPath;
    return { status: "added", oldPath: path, newPath: path };
  }
  if (h.plusIsNull || h.deletedFile) {
    const path = oldPath === "" ? newPath : oldPath;
    return { status: "deleted", oldPath: path, newPath: path };
  }
  const renamed = h.renameFrom !== null || h.renameTo !== null || oldPath !== newPath;
  return { status: renamed ? "renamed" : "modified", oldPath, newPath };
}

/** Parse the section whose `diff --git` line is `lines[start]`. */
function parseSection(lines: readonly string[], start: number, lineOffset: number): SectionResult {
  const header = newHeader(lines[start] ?? "");
  let i = start + 1;

  // IN_HEADER: collect metadata until the first hunk or the next section.
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (isSectionStart(line) || line.startsWith("@@")) break;
    applyHeaderLine(header, line);
    i += 1;
    if (header.isBinary) break;
  }

  const { status, oldPath, newPath } = resolve(header);
  const hunks: Hunk[] = [];
  if (header.isBinary) {
    // Binary payloads (`literal`, base85 lines) carry no hunks (Requirement 7.6).
    i = skipToSection(lines, i);
  }

  // IN_HUNK: read hunks; stray non-hunk lines between hunks are ignored.
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (isSectionStart(line)) break;
    if (!line.startsWith("@@")) {
      i += 1;
      continue;
    }
    const read = readHunk(lines, i);
    if (!read.ok) {
      const issue: ParseIssue = {
        code: "malformed-hunk",
        message: read.message,
        path: newPath,
        line: lineOffset + read.line,
      };
      return { ok: false, issue, next: skipToSection(lines, read.next) };
    }
    hunks.push(read.hunk);
    i = read.next;
  }

  const file: FileDiff = {
    oldPath,
    newPath,
    status,
    isBinary: header.isBinary,
    patchUnavailable: false,
    hunks,
  };
  return { ok: true, file, next: i };
}

/**
 * Parse pre-split LF lines (internal helper shared with `parseGitLog`).
 *
 * `lineOffset` is added to every Parse_Issue `line`, so a caller parsing a
 * sub-region whose first line is input line `lineOffset + 1` gets 1-based
 * line numbers in the full input. Never throws.
 */
export function parseDiffLines(lines: readonly string[], lineOffset: number): DiffParseResult {
  const files: FileDiff[] = [];
  const issues: ParseIssue[] = [];
  let i = 0;
  while (i < lines.length) {
    if (!(lines[i] ?? "").startsWith(DIFF_GIT)) {
      i += 1;
      continue;
    }
    const section = parseSection(lines, i, lineOffset);
    if (section.ok) files.push(section.file);
    else issues.push(section.issue);
    // A section always consumes its own `diff --git` line, so this advances.
    i = Math.max(section.next, i + 1);
  }
  return { files, issues };
}

/**
 * Parse Raw_Diff_Text (`git diff` output) into File_Diffs (Requirement 7).
 *
 * Line endings are normalized by `splitDiffLines` (Requirement 7.1).
 * Returns one File_Diff per well-formed `diff --git` section in input order
 * (Requirement 7.2); text with no `diff --git` section yields zero
 * File_Diffs and zero Parse_Issues (Requirement 7.11). Never throws.
 */
export function parseUnifiedDiff(text: string): DiffParseResult {
  return parseDiffLines(splitDiffLines(text), 0);
}
