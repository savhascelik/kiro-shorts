/**
 * Code_Window building (Requirement 11, D5).
 *
 * `buildCodeWindow` turns one (already redacted) Hunk into a before/after
 * pair of line arrays that fits a 9:16 screen. Nothing here throws.
 *
 * Conventions chosen where the requirements leave room:
 *
 * - Sides are counted from the actual Hunk_Lines, not the header counts.
 * - `startLineBefore` is `hunk.oldStart` plus the number of Old_Side lines
 *   that precede the selected range (likewise `startLineAfter` with
 *   `newStart` and New_Side lines). When a side of the result is empty there
 *   is no first line, so the value is the 1-based number the next line of that
 *   side would have; for a side with zero lines in the whole Hunk this is the
 *   header start verbatim (for example `0` for the Old_Side of an added file,
 *   `@@ -0,0 +1,3 @@`).
 * - A Hunk with no Changed_Line whose sides exceed Max_Window_Lines is
 *   anchored at its first Hunk_Line (index 0); the forward phase is skipped
 *   and the alternating phase grows the range from there.
 */

import type { Hunk, HunkLine } from "./types.js";

/** Min_Window_Lines: sides shorter than this are flagged `belowMinimum`. */
export const MIN_WINDOW_LINES = 12;

/** Max_Window_Lines: neither side of a Code_Window exceeds this. */
export const MAX_WINDOW_LINES = 28;

/** The before/after code for one Hunk (Code_Window). */
export interface CodeWindow {
  /** Old_Side texts (context + delete) of the selected range, verbatim. */
  codeBefore: string[];
  /** New_Side texts (context + add) of the selected range, verbatim. */
  codeAfter: string[];
  /** 1-based original line number of `codeBefore[0]`. */
  startLineBefore: number;
  /** 1-based original line number of `codeAfter[0]`. */
  startLineAfter: number;
  /** True when the selected range omits at least one Changed_Line. */
  truncated: boolean;
  /** True when both sides of the Hunk have fewer than Min_Window_Lines lines. */
  belowMinimum: boolean;
}

/** True when the line belongs to the Old_Side. */
function isOld(line: HunkLine): boolean {
  return line.kind !== "add";
}

/** True when the line belongs to the New_Side. */
function isNew(line: HunkLine): boolean {
  return line.kind !== "delete";
}

/** True when the line is a Changed_Line. */
function isChanged(line: HunkLine): boolean {
  return line.kind !== "context";
}

/** Old_Side and New_Side line counts of a slice of Hunk_Lines. */
interface SideCounts {
  old: number;
  new: number;
}

function countSides(lines: readonly HunkLine[], from: number, to: number): SideCounts {
  const counts: SideCounts = { old: 0, new: 0 };
  for (let i = from; i < to; i++) {
    const line = lines[i];
    if (line === undefined) continue;
    if (isOld(line)) counts.old++;
    if (isNew(line)) counts.new++;
  }
  return counts;
}

/** Whether adding `line` keeps both sides within Max_Window_Lines. */
function fits(counts: SideCounts, line: HunkLine): boolean {
  const old = counts.old + (isOld(line) ? 1 : 0);
  const neu = counts.new + (isNew(line) ? 1 : 0);
  return old <= MAX_WINDOW_LINES && neu <= MAX_WINDOW_LINES;
}

/** Adds `line` to `counts` in place. */
function add(counts: SideCounts, line: HunkLine): void {
  if (isOld(line)) counts.old++;
  if (isNew(line)) counts.new++;
}

/** Half-open range `[lo, hi)` of Hunk_Line indexes. */
interface Range {
  lo: number;
  hi: number;
}

/**
 * Selection rule (Requirement 11.3): start at the first Changed_Line, extend
 * forward toward the last Changed_Line while both sides fit, then alternately
 * add one preceding and one following line until neither fits.
 *
 * Side counts only grow, so a line that does not fit now never fits later;
 * once a direction fails (or runs out of lines) it stays closed and the other
 * direction keeps going alone.
 */
function selectRange(lines: readonly HunkLine[], first: number, last: number): Range {
  const n = lines.length;
  const counts: SideCounts = { old: 0, new: 0 };
  let lo = first;
  let hi = first;

  // Forward phase: [first, last], one line at a time while it fits.
  while (hi <= last) {
    const line = lines[hi];
    if (line === undefined || !fits(counts, line)) break;
    add(counts, line);
    hi++;
  }

  // Alternating phase: preceding first, then following.
  let backOpen = true;
  let forwardOpen = true;
  while (backOpen || forwardOpen) {
    if (backOpen) {
      const line = lo > 0 ? lines[lo - 1] : undefined;
      if (line !== undefined && fits(counts, line)) {
        add(counts, line);
        lo--;
      } else {
        backOpen = false;
      }
    }
    if (forwardOpen) {
      const line = hi < n ? lines[hi] : undefined;
      if (line !== undefined && fits(counts, line)) {
        add(counts, line);
        hi++;
      } else {
        forwardOpen = false;
      }
    }
  }

  return { lo, hi };
}

/** Old_Side and New_Side texts of `lines[lo, hi)`, verbatim. */
function sideTexts(lines: readonly HunkLine[], range: Range): { before: string[]; after: string[] } {
  const before: string[] = [];
  const after: string[] = [];
  for (let i = range.lo; i < range.hi; i++) {
    const line = lines[i];
    if (line === undefined) continue;
    if (isOld(line)) before.push(line.text);
    if (isNew(line)) after.push(line.text);
  }
  return { before, after };
}

/**
 * Builds the Code_Window of one Hunk (Requirements 11.1–11.7).
 *
 * The result always satisfies the Code_Window invariant (Requirement 11.8): each
 * side has at most Max_Window_Lines lines and is a contiguous subsequence of
 * that side's texts, because it is derived from one contiguous Hunk_Line range.
 */
export function buildCodeWindow(hunk: Hunk): CodeWindow {
  const lines = hunk.lines;
  const total = countSides(lines, 0, lines.length);
  const belowMinimum = total.old < MIN_WINDOW_LINES && total.new < MIN_WINDOW_LINES;

  let range: Range;
  let truncated = false;

  if (total.old <= MAX_WINDOW_LINES && total.new <= MAX_WINDOW_LINES) {
    // Requirement 11.1 / 11.5: the full Hunk, unpadded.
    range = { lo: 0, hi: lines.length };
  } else {
    let first = -1;
    let last = -1;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line === undefined || !isChanged(line)) continue;
      if (first < 0) first = i;
      last = i;
    }
    // No Changed_Line: anchor at index 0 and skip the forward phase.
    range = first < 0 ? selectRange(lines, 0, -1) : selectRange(lines, first, last);
    // Requirement 11.4: the range never starts after `first`, so only a
    // Changed_Line past the end can be omitted.
    truncated = last >= range.hi;
  }

  const lead = countSides(lines, 0, range.lo);
  const { before, after } = sideTexts(lines, range);

  return {
    codeBefore: before,
    codeAfter: after,
    startLineBefore: hunk.oldStart + lead.old,
    startLineAfter: hunk.newStart + lead.new,
    truncated,
    belowMinimum,
  };
}
