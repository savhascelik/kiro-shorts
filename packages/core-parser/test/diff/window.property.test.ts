import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { buildCodeWindow, MAX_WINDOW_LINES, MIN_WINDOW_LINES } from "../../src/diff";
import type { Hunk, HunkLine, LineKind } from "../../src/diff/types";

/** Line texts from a tiny alphabet so duplicate texts are common. */
const textArb = fc.constantFrom("a", "b", "c", "", "  x");

/** A run of `length` lines of one kind (long context / add-only / delete-only runs). */
function runArb(kind: LineKind): fc.Arbitrary<HunkLine[]> {
  return fc.array(
    textArb.map((text): HunkLine => ({ kind, text })),
    { minLength: 1, maxLength: 40 },
  );
}

/** Scattered changes: each line's kind chosen independently. */
const scatteredArb: fc.Arbitrary<HunkLine[]> = fc.array(
  fc
    .tuple(fc.constantFrom<LineKind>("context", "add", "delete"), textArb)
    .map(([kind, text]): HunkLine => ({ kind, text })),
  { minLength: 1, maxLength: 20 },
);

const segmentArb = fc.oneof(
  runArb("context"),
  runArb("add"),
  runArb("delete"),
  scatteredArb,
);

/** 0–80 Hunk_Lines built from mixed segments. */
const linesArb: fc.Arbitrary<HunkLine[]> = fc
  .array(segmentArb, { maxLength: 6 })
  .map((segments) => segments.flat().slice(0, 80));

/** A Hunk whose header counts are consistent with its lines. */
const hunkArb: fc.Arbitrary<Hunk> = fc
  .tuple(linesArb, fc.nat({ max: 5000 }), fc.nat({ max: 5000 }))
  .map(([lines, oldStart, newStart]) => ({
    oldStart,
    oldCount: lines.filter((l) => l.kind !== "add").length,
    newStart,
    newCount: lines.filter((l) => l.kind !== "delete").length,
    heading: "",
    lines,
  }));

describe("buildCodeWindow (property)", () => {
  // Feature: core-parser-engine, Property 12: Code window invariant
  // **Validates: Requirements 11.8**
  it("keeps each side within Max_Window_Lines as a contiguous, correctly positioned subsequence", () => {
    fc.assert(
      fc.property(hunkArb, (hunk) => {
        const oldTexts = hunk.lines.filter((l) => l.kind !== "add").map((l) => l.text);
        const newTexts = hunk.lines.filter((l) => l.kind !== "delete").map((l) => l.text);

        const window = buildCodeWindow(hunk);

        // Size bound on each side.
        expect(window.codeBefore.length).toBeLessThanOrEqual(MAX_WINDOW_LINES);
        expect(window.codeAfter.length).toBeLessThanOrEqual(MAX_WINDOW_LINES);

        // Contiguity checked by position: the side equals the slice at the
        // offset implied by its start line (duplicates make text search unsafe).
        if (window.codeBefore.length > 0) {
          const offset = window.startLineBefore - hunk.oldStart;
          expect(offset).toBeGreaterThanOrEqual(0);
          expect(offset + window.codeBefore.length).toBeLessThanOrEqual(oldTexts.length);
          expect(window.codeBefore).toEqual(
            oldTexts.slice(offset, offset + window.codeBefore.length),
          );
        }
        if (window.codeAfter.length > 0) {
          const offset = window.startLineAfter - hunk.newStart;
          expect(offset).toBeGreaterThanOrEqual(0);
          expect(offset + window.codeAfter.length).toBeLessThanOrEqual(newTexts.length);
          expect(window.codeAfter).toEqual(
            newTexts.slice(offset, offset + window.codeAfter.length),
          );
        }

        // belowMinimum ⇔ both sides of the Hunk are shorter than Min_Window_Lines.
        expect(window.belowMinimum).toBe(
          oldTexts.length < MIN_WINDOW_LINES && newTexts.length < MIN_WINDOW_LINES,
        );
      }),
      { numRuns: 100 },
    );
  });
});
