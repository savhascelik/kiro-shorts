// SPDX-License-Identifier: MIT
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { parseUnifiedDiff, printUnifiedDiff } from "../../src/diff";
import type { FileDiff, FileStatus, Hunk, HunkLine, LineKind } from "../../src/diff";
import { normalizePath } from "../../src/paths/normalize";

// ---------------------------------------------------------------------------
// Generators for valid File_Diff lists (the parser/printer model).
//
// Validity, as defined by `parseUnifiedDiff` and mirrored by `printUnifiedDiff`:
// - Paths are non-empty Normalized_Paths (no `\`, no `//`, no leading `./`).
//   Any other character is allowed; the printer C-quotes spaces, quotes,
//   control characters, and non-ASCII.
// - `modified`, `added`, and `deleted` have `oldPath === newPath`;
//   `renamed` may use any two paths.
// - `isBinary` implies zero hunks; `patchUnavailable` is always false.
// - Hunk counts equal the Old_Side (context + delete) and New_Side
//   (context + add) line counts. Headings and line texts contain no `\n`
//   and do not end with `\r` (CRLF is folded to LF before parsing,
//   Requirement 7.1). `noNewlineAtEof` is `true` or omitted, never `false`.
// ---------------------------------------------------------------------------

/** Characters that stress quoting, prefixes, and line classification. */
const trickyChar = fc.constantFrom(
  " ",
  "\t",
  "\r",
  '"',
  "\\",
  "+",
  "-",
  "@",
  "/",
  ".",
  "a",
  "b",
  "é",
  "日",
  "😀",
  "\u2028",
  "\x00",
  "\x7f",
);

/** One character for line text, headings, and paths: tricky or arbitrary. */
const anyChar = fc.oneof(
  { weight: 3, arbitrary: trickyChar },
  { weight: 2, arbitrary: fc.string({ unit: "binary", minLength: 1, maxLength: 1 }) },
);

/** Single-line text: no `\n`, no trailing `\r`. */
const lineText = fc
  .string({ unit: anyChar, maxLength: 16 })
  .map((s) => s.replace(/\n/g, ""))
  .filter((s) => !s.endsWith("\r"));

/** A non-empty Normalized_Path. */
const pathArb = fc
  .string({ unit: anyChar, minLength: 1, maxLength: 16 })
  .map(normalizePath)
  .filter((p) => p !== "");

const kindArb: fc.Arbitrary<LineKind> = fc.constantFrom("context", "add", "delete");

const hunkLineArb: fc.Arbitrary<HunkLine> = fc
  .record({ kind: kindArb, text: lineText, marked: fc.boolean() })
  .map(({ kind, text, marked }) =>
    marked ? { kind, text, noNewlineAtEof: true } : { kind, text },
  );

const startArb = fc.oneof(fc.nat({ max: 10_000 }), fc.maxSafeNat());

const hunkArb: fc.Arbitrary<Hunk> = fc
  .record({
    oldStart: startArb,
    newStart: startArb,
    heading: lineText,
    lines: fc.array(hunkLineArb, { maxLength: 8 }),
  })
  .map(({ oldStart, newStart, heading, lines }) => ({
    oldStart,
    oldCount: lines.filter((l) => l.kind !== "add").length,
    newStart,
    newCount: lines.filter((l) => l.kind !== "delete").length,
    heading,
    lines,
  }));

const statusArb: fc.Arbitrary<FileStatus> = fc.constantFrom(
  "added",
  "deleted",
  "modified",
  "renamed",
);

const fileDiffArb: fc.Arbitrary<FileDiff> = fc
  .record({
    status: statusArb,
    oldPath: pathArb,
    otherPath: pathArb,
    isBinary: fc.boolean(),
    hunks: fc.array(hunkArb, { maxLength: 3 }),
  })
  .map(({ status, oldPath, otherPath, isBinary, hunks }) => ({
    oldPath,
    newPath: status === "renamed" ? otherPath : oldPath,
    status,
    isBinary,
    patchUnavailable: false,
    hunks: isBinary ? [] : hunks,
  }));

const fileListArb = fc.array(fileDiffArb, { maxLength: 4 });

describe("printUnifiedDiff / parseUnifiedDiff (property)", () => {
  // Feature: core-parser-engine, Property 8: Diff print/parse round-trip from model
  // **Validates: Requirements 9.2**
  it("parsing the printed diff reproduces the original File_Diff list", () => {
    fc.assert(
      fc.property(fileListArb, (files) => {
        const parsed = parseUnifiedDiff(printUnifiedDiff(files));
        expect(parsed.issues).toEqual([]);
        expect(parsed.files).toStrictEqual(files);
      }),
      { numRuns: 100 },
    );
  });
});
