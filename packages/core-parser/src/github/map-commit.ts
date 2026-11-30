/**
 * Single-commit payload mapping (Requirements 19.2–19.4, 19.8).
 *
 * Input: the JSON body of `GET /repos/{owner}/{repo}/commits/{ref}`.
 * Output: a Parsed_Commit shaped like `parseGitLog` output, so GitHub data
 * and local `git log -p` data flow through the same pipeline.
 *
 * Decisions:
 * - Commit-level required fields are `sha`, `parents[].sha`,
 *   `commit.author.{name,email,date}`, `commit.message`, and `files`. If any
 *   is missing or mistyped, no commit is returned; every such field yields
 *   an `invalid-github-payload` issue with its JSON Pointer.
 * - A malformed `files` entry (not an object, no string `filename` or
 *   `status`, an unknown `status`, or a `renamed` entry without a string
 *   `previous_filename`) is skipped with an `invalid-github-payload` issue;
 *   the commit and its other files are kept. GitHub's `unchanged` status is
 *   not in the Requirement 19.3 table and is treated as unknown.
 * - Path model matches `parseUnifiedDiff`: `added` (including `copied`) and
 *   `deleted` store the real path on both sides; `renamed` stores
 *   `previous_filename` → `filename`. All paths are `normalizePath`ed.
 * - A `patch` string is parsed with the Requirement 7 hunk rules
 *   (`readHunk`). GitHub patches carry no `diff --git`/`---`/`+++` headers,
 *   so non-`@@` lines between hunks are ignored, as in `parseUnifiedDiff`.
 *   A malformed hunk drops that File_Diff with a `malformed-hunk` issue whose
 *   `line` is 1-based within the patch (Requirement 7.10).
 * - No `patch` string ⇒ zero hunks and `patchUnavailable: true`
 *   (Requirement 19.4). GitHub omits the patch for binary and very large
 *   files without saying which, so `isBinary` is always false.
 * - `authorDate` is the raw `commit.author.date` string, never parsed.
 *
 * Never throws (all reads go through `payload.ts`).
 */

import { readHunk } from "../diff/hunk.js";
import { splitDiffLines } from "../diff/split-lines.js";
import type { FileDiff, FileStatus, Hunk, ParsedCommit } from "../diff/types.js";
import { normalizePath } from "../paths/normalize.js";
import type { ParseIssue } from "../util/result.js";
import {
  isRecord,
  own,
  payloadIssue,
  requireArray,
  requireRecord,
  requireString,
} from "./payload.js";

/** A successfully mapped commit plus non-fatal issues (skipped files, bad hunks). */
export interface CommitMapResult {
  commit: ParsedCommit;
  issues: ParseIssue[];
}

/** A commit payload that could not be mapped; `issues` is never empty. */
export interface CommitMapFailure {
  issues: ParseIssue[];
}

/** GitHub `files[].status` → File_Diff status (Requirement 19.3). */
const STATUS_MAP: ReadonlyMap<string, FileStatus> = new Map<string, FileStatus>([
  ["added", "added"],
  ["removed", "deleted"],
  ["modified", "modified"],
  ["renamed", "renamed"],
  ["copied", "added"],
  ["changed", "modified"],
]);

/** Outcome of parsing one `patch` string. */
type PatchResult =
  | { readonly ok: true; readonly hunks: Hunk[] }
  | { readonly ok: false; readonly line: number; readonly message: string };

/** Parse a GitHub `patch` string (hunks only, no file headers). */
function parsePatch(patch: string): PatchResult {
  const lines = splitDiffLines(patch);
  const hunks: Hunk[] = [];
  let i = 0;
  while (i < lines.length) {
    if (!(lines[i] ?? "").startsWith("@@")) {
      i += 1;
      continue;
    }
    const read = readHunk(lines, i);
    if (!read.ok) return { ok: false, line: read.line, message: read.message };
    hunks.push(read.hunk);
    i = Math.max(read.next, i + 1);
  }
  return { ok: true, hunks };
}

/** Map one `files[index]` entry, or record why it was skipped. */
function mapFileEntry(entry: unknown, index: number, issues: ParseIssue[]): FileDiff | null {
  const base = `/files/${index}`;
  if (!isRecord(entry)) {
    issues.push(payloadIssue(base, "an object"));
    return null;
  }
  const local: ParseIssue[] = [];
  const filename = requireString(entry, "filename", `${base}/filename`, local);
  const rawStatus = requireString(entry, "status", `${base}/status`, local);
  const status = rawStatus === null ? undefined : STATUS_MAP.get(rawStatus);
  if (rawStatus !== null && status === undefined) {
    local.push(payloadIssue(`${base}/status`, "a known file status"));
  }
  let previous: string | null = null;
  if (rawStatus === "renamed") {
    previous = requireString(entry, "previous_filename", `${base}/previous_filename`, local);
  }
  issues.push(...local);
  if (filename === null || status === undefined || local.length > 0) return null;

  const newPath = normalizePath(filename);
  const oldPath = status === "renamed" && previous !== null ? normalizePath(previous) : newPath;
  const patch = own(entry, "patch");
  if (typeof patch !== "string") {
    return { oldPath, newPath, status, isBinary: false, patchUnavailable: true, hunks: [] };
  }
  const parsed = parsePatch(patch);
  if (!parsed.ok) {
    issues.push({ code: "malformed-hunk", message: parsed.message, path: newPath, line: parsed.line });
    return null;
  }
  return { oldPath, newPath, status, isBinary: false, patchUnavailable: false, hunks: parsed.hunks };
}

/** Read `parents[].sha` in order; records an issue per bad entry. */
function readParents(payload: unknown, issues: ParseIssue[]): string[] | null {
  const parents = requireArray(payload, "parents", "/parents", issues);
  if (parents === null) return null;
  const shas: string[] = [];
  let ok = true;
  parents.forEach((parent, index) => {
    const sha = requireString(parent, "sha", `/parents/${index}/sha`, issues);
    if (sha === null) ok = false;
    else shas.push(sha);
  });
  return ok ? shas : null;
}

/**
 * Map a single-commit payload to a Parsed_Commit (Requirements 19.2–19.4).
 * Returns `{ issues }` only, with `invalid-github-payload` issues, when the
 * payload is not an object or lacks a commit-level field (Requirement 19.8).
 * Never throws.
 */
export function mapCommitPayload(payload: unknown): CommitMapResult | CommitMapFailure {
  if (!isRecord(payload)) return { issues: [payloadIssue("", "an object")] };
  const fatal: ParseIssue[] = [];
  const sha = requireString(payload, "sha", "/sha", fatal);
  const parentShas = readParents(payload, fatal);
  const commit = requireRecord(payload, "commit", "/commit", fatal);
  const author =
    commit === null ? null : requireRecord(commit, "author", "/commit/author", fatal);
  const name = author === null ? null : requireString(author, "name", "/commit/author/name", fatal);
  const email =
    author === null ? null : requireString(author, "email", "/commit/author/email", fatal);
  const date = author === null ? null : requireString(author, "date", "/commit/author/date", fatal);
  const message =
    commit === null ? null : requireString(commit, "message", "/commit/message", fatal);
  const entries = requireArray(payload, "files", "/files", fatal);

  if (
    fatal.length > 0 ||
    sha === null ||
    parentShas === null ||
    name === null ||
    email === null ||
    date === null ||
    message === null ||
    entries === null
  ) {
    return { issues: fatal };
  }

  const issues: ParseIssue[] = [];
  const files: FileDiff[] = [];
  entries.forEach((entry, index) => {
    const file = mapFileEntry(entry, index, issues);
    if (file !== null) files.push(file);
  });
  return {
    commit: {
      sha,
      parentShas,
      authorName: name,
      authorEmail: email,
      authorDate: date,
      message,
      files,
    },
    issues,
  };
}
