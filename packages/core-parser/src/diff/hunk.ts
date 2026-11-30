/**
 * Hunk parsing pieces (Requirements 7.8, 7.9, 7.10).
 *
 * `parseUnifiedDiff` calls `readHunk` once per `@@` line. The smaller pieces
 * (`parseHunkHeader`, `classifyHunkLine`, `validateHunkCounts`) are exported
 * for the printer and tests. Nothing here throws.
 */

import type { Hunk, HunkLine, LineKind } from "./types.js";

/** The numbers and heading of one `@@ ... @@` header line. */
export interface HunkHeader {
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  /** Text after the second `@@`, with one leading space removed. */
  heading: string;
}

/** Classification of one line inside a hunk body. */
export type HunkBodyLine =
  | { readonly type: "line"; readonly kind: LineKind; readonly text: string }
  | { readonly type: "no-newline" }
  | { readonly type: "other" };

/** Outcome of `readHunk`. */
export type ReadHunkResult =
  | { readonly ok: true; readonly hunk: Hunk; readonly next: number }
  | {
      readonly ok: false;
      /** 1-based line number (within `lines`) of the hunk header. */
      readonly line: number;
      readonly message: string;
      /** 0-based index of the first line not consumed. */
      readonly next: number;
    };

// `s` (dotAll): the heading may contain `\r`, U+2028, or U+2029, which a
// plain `.` rejects. Input lines are already split on LF.
const HEADER_PATTERN = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/s;

/** Parse a decimal count, defaulting to 1 when omitted (Requirement 7.8). */
function parseCount(digits: string | undefined): number | null {
  if (digits === undefined) return 1;
  return parseNumber(digits);
}

/** Parse decimal digits into a safe integer, or `null`. */
function parseNumber(digits: string | undefined): number | null {
  if (digits === undefined) return null;
  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * Parse a hunk header `@@ -a[,b] +c[,d] @@[ heading]`.
 *
 * A missing count defaults to 1 (Requirement 7.8). Returns `null` for any
 * other shape (malformed header, Requirement 7.10).
 */
export function parseHunkHeader(line: string): HunkHeader | null {
  const match = HEADER_PATTERN.exec(line);
  if (match === null) return null;
  const oldStart = parseNumber(match[1]);
  const oldCount = parseCount(match[2]);
  const newStart = parseNumber(match[3]);
  const newCount = parseCount(match[4]);
  if (
    oldStart === null ||
    oldCount === null ||
    newStart === null ||
    newCount === null
  ) {
    return null;
  }
  const rest = match[5] ?? "";
  const heading = rest.startsWith(" ") ? rest.slice(1) : rest;
  return { oldStart, oldCount, newStart, newCount, heading };
}

/**
 * Classify one hunk body line by its first character: ` ` context, `+` add,
 * `-` delete, `\` no-newline marker (any text after the backslash, since git
 * may localize the message). Everything else, including `""`, is `other`.
 */
export function classifyHunkLine(line: string): HunkBodyLine {
  const prefix = line.charAt(0);
  const text = line.slice(1);
  if (prefix === " ") return { type: "line", kind: "context", text };
  if (prefix === "+") return { type: "line", kind: "add", text };
  if (prefix === "-") return { type: "line", kind: "delete", text };
  if (prefix === "\\") return { type: "no-newline" };
  return { type: "other" };
}

/** Number of Old_Side (`context` + `delete`) and New_Side (`context` + `add`) lines. */
export function countSides(lines: readonly HunkLine[]): {
  oldSide: number;
  newSide: number;
} {
  let oldSide = 0;
  let newSide = 0;
  for (const line of lines) {
    if (line.kind !== "add") oldSide += 1;
    if (line.kind !== "delete") newSide += 1;
  }
  return { oldSide, newSide };
}

/** True when the Old_Side and New_Side sizes equal the header counts (Requirement 7.10). */
export function validateHunkCounts(hunk: Hunk): boolean {
  const { oldSide, newSide } = countSides(hunk.lines);
  return oldSide === hunk.oldCount && newSide === hunk.newCount;
}

/**
 * Record a no-newline marker on the last line (Requirement 7.9). Returns
 * false when there is no preceding line or it is already marked.
 */
function markLast(out: HunkLine[]): boolean {
  const index = out.length - 1;
  const last = out[index];
  if (last === undefined || last.noNewlineAtEof === true) return false;
  out[index] = { ...last, noNewlineAtEof: true };
  return true;
}

/**
 * Read one hunk starting at `lines[start]` (its `@@` header).
 *
 * Body lines are consumed until both header counts are met, then one
 * trailing no-newline marker is consumed if present. Markers attach to the
 * preceding line and are not stored as Hunk_Lines (Requirement 7.9).
 *
 * Fails, reporting the 1-based header line, when the header is malformed,
 * a side would exceed its count, the body ends early or hits a non-body
 * line, a marker has no line to attach to, or another body line or marker
 * follows the completed hunk (Requirement 7.10). Line numbers are relative to
 * `lines`; callers parsing a sub-region add their own offset.
 */
export function readHunk(lines: readonly string[], start: number): ReadHunkResult {
  const headerLine = start + 1;
  const fail = (message: string, next: number): ReadHunkResult => ({
    ok: false,
    line: headerLine,
    message,
    next,
  });
  const header = parseHunkHeader(lines[start] ?? "");
  if (header === null) return fail("Malformed hunk header", start + 1);

  const out: HunkLine[] = [];
  let oldSeen = 0;
  let newSeen = 0;
  let i = start + 1;
  while (oldSeen < header.oldCount || newSeen < header.newCount) {
    const raw = lines[i];
    if (raw === undefined) return fail("Hunk ended before its header counts", i);
    const body = classifyHunkLine(raw);
    if (body.type === "other") return fail("Hunk ended before its header counts", i);
    if (body.type === "no-newline") {
      if (!markLast(out)) return fail("Misplaced no-newline marker", i);
      i += 1;
      continue;
    }
    const usesOld = body.kind !== "add";
    const usesNew = body.kind !== "delete";
    if ((usesOld && oldSeen >= header.oldCount) || (usesNew && newSeen >= header.newCount)) {
      return fail("Hunk line counts do not match its header", i);
    }
    if (usesOld) oldSeen += 1;
    if (usesNew) newSeen += 1;
    out.push({ kind: body.kind, text: body.text });
    i += 1;
  }

  const trailing = lines[i];
  if (trailing !== undefined && classifyHunkLine(trailing).type === "no-newline") {
    if (!markLast(out)) return fail("Misplaced no-newline marker", i);
    i += 1;
  }
  const after = lines[i];
  if (after !== undefined && classifyHunkLine(after).type !== "other") {
    return fail("Hunk line counts do not match its header", i);
  }

  const hunk: Hunk = { ...header, lines: out };
  if (!validateHunkCounts(hunk)) return fail("Hunk line counts do not match its header", i);
  return { ok: true, hunk, next: i };
}
