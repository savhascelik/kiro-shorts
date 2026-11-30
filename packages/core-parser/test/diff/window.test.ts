import { describe, expect, it } from "vitest";
import { buildCodeWindow, MAX_WINDOW_LINES, MIN_WINDOW_LINES } from "../../src/diff";
import type { Hunk, HunkLine } from "../../src/diff/types";

// Unit tests for the Window_Builder branches (Requirement 11, D5).
// Every expected window below is hand-computed from the selection rule.

const ctx = (text: string): HunkLine => ({ kind: "context", text });
const add = (text: string): HunkLine => ({ kind: "add", text });
const del = (text: string): HunkLine => ({ kind: "delete", text });

/** `count` lines `${prefix}${from}`, `${prefix}${from + 1}`, ... built with `make`. */
function run(make: (text: string) => HunkLine, prefix: string, count: number, from = 0): HunkLine[] {
  return Array.from({ length: count }, (_, i) => make(`${prefix}${from + i}`));
}

/** Texts `${prefix}${from}` .. `${prefix}${to}` inclusive. */
function texts(prefix: string, from: number, to: number): string[] {
  return Array.from({ length: to - from + 1 }, (_, i) => `${prefix}${from + i}`);
}

/** A Hunk whose header counts match its lines. */
function hunk(oldStart: number, newStart: number, lines: HunkLine[]): Hunk {
  return {
    oldStart,
    oldCount: lines.filter((l) => l.kind !== "add").length,
    newStart,
    newCount: lines.filter((l) => l.kind !== "delete").length,
    heading: "",
    lines,
  };
}

describe("window constants", () => {
  it("uses Min 12 and Max 28", () => {
    expect(MIN_WINDOW_LINES).toBe(12);
    expect(MAX_WINDOW_LINES).toBe(28);
  });
});

describe("buildCodeWindow: below minimum (Requirements 11.1, 11.5)", () => {
  it("returns a small hunk in full, unpadded, with belowMinimum true", () => {
    const h = hunk(5, 7, [ctx("a"), ctx("b"), del("old"), add("new"), ctx("c"), ctx("d")]);
    expect(buildCodeWindow(h)).toEqual({
      codeBefore: ["a", "b", "old", "c", "d"],
      codeAfter: ["a", "b", "new", "c", "d"],
      startLineBefore: 5,
      startLineAfter: 7,
      truncated: false,
      belowMinimum: true,
    });
  });

  it("flags belowMinimum when both sides have 11 lines", () => {
    // 10 context + 1 delete + 1 add: Old_Side 11, New_Side 11.
    const h = hunk(1, 1, [...run(ctx, "c", 10), del("x"), add("y")]);
    const w = buildCodeWindow(h);
    expect(w.belowMinimum).toBe(true);
    expect(w.codeBefore).toHaveLength(11);
    expect(w.codeAfter).toHaveLength(11);
  });

  it("clears belowMinimum when only one side reaches 12 lines", () => {
    // 11 context + 1 add: Old_Side 11, New_Side 12.
    const h = hunk(1, 1, [...run(ctx, "c", 11), add("y")]);
    const w = buildCodeWindow(h);
    expect(w.belowMinimum).toBe(false);
    expect(w.truncated).toBe(false);
    expect(w.codeBefore).toEqual(texts("c", 0, 10));
    expect(w.codeAfter).toEqual([...texts("c", 0, 10), "y"]);
  });

  it("clears belowMinimum for an add-only hunk of 12 lines with an empty Old_Side", () => {
    const h = hunk(0, 1, run(add, "a", 12));
    const w = buildCodeWindow(h);
    expect(w.belowMinimum).toBe(false);
    expect(w.codeBefore).toEqual([]);
    expect(w.codeAfter).toEqual(texts("a", 0, 11));
  });

  it("sizes sides from actual lines, not header counts", () => {
    const h: Hunk = { ...hunk(3, 3, [ctx("a"), add("b")]), oldCount: 100, newCount: 100 };
    const w = buildCodeWindow(h);
    expect(w.belowMinimum).toBe(true);
    expect(w.truncated).toBe(false);
    expect(w.codeBefore).toEqual(["a"]);
    expect(w.codeAfter).toEqual(["a", "b"]);
  });
});

describe("buildCodeWindow: exactly Max (Requirement 11.1)", () => {
  it("keeps a hunk with exactly 28 lines per side in full", () => {
    // 14 context, delete, add, 13 context: each side 27 context + 1 changed = 28.
    const lines = [...run(ctx, "c", 14), del("old"), add("new"), ...run(ctx, "c", 13, 14)];
    const w = buildCodeWindow(hunk(40, 50, lines));
    expect(w.codeBefore).toEqual([...texts("c", 0, 13), "old", ...texts("c", 14, 26)]);
    expect(w.codeAfter).toEqual([...texts("c", 0, 13), "new", ...texts("c", 14, 26)]);
    expect(w.codeBefore).toHaveLength(MAX_WINDOW_LINES);
    expect(w.codeAfter).toHaveLength(MAX_WINDOW_LINES);
    expect(w.startLineBefore).toBe(40);
    expect(w.startLineAfter).toBe(50);
    expect(w.truncated).toBe(false);
    expect(w.belowMinimum).toBe(false);
  });
});

describe("buildCodeWindow: over Max (Requirements 11.2, 11.3, 11.4)", () => {
  it("centres a context-heavy hunk on its change, preceding line first", () => {
    // idx 0-19 c0..c19, idx 20 delete, idx 21 add, idx 22-41 c20..c39 (41 per side).
    // Forward phase takes idx 20-21 (1,1). Alternating adds 27 context lines:
    // 14 before (idx 6-19) and 13 after (idx 22-34), reaching 28 per side.
    const lines = [...run(ctx, "c", 20), del("old"), add("new"), ...run(ctx, "c", 20, 20)];
    expect(buildCodeWindow(hunk(100, 200, lines))).toEqual({
      codeBefore: [...texts("c", 6, 19), "old", ...texts("c", 20, 32)],
      codeAfter: [...texts("c", 6, 19), "new", ...texts("c", 20, 32)],
      startLineBefore: 106,
      startLineAfter: 206,
      truncated: false,
      belowMinimum: false,
    });
  });

  it("trims context but keeps all changed lines when they fit (truncated false)", () => {
    // idx 0-29 c0..c29, idx 30-34 a0..a4, idx 35-36 c30..c31.
    // Old_Side 32, New_Side 37. Forward: 5 adds (0,5). Alternating: c29, c30,
    // c28, c31, c27; the forward direction then runs out and stays closed, so
    // back alone adds c26..c9 until New_Side is 28. Range idx 9-36.
    const lines = [...run(ctx, "c", 30), ...run(add, "a", 5), ...run(ctx, "c", 2, 30)];
    const w = buildCodeWindow(hunk(1, 1, lines));
    expect(w.codeBefore).toEqual(texts("c", 9, 31));
    expect(w.codeAfter).toEqual([...texts("c", 9, 29), ...texts("a", 0, 4), "c30", "c31"]);
    expect(w.codeBefore).toHaveLength(23);
    expect(w.codeAfter).toHaveLength(MAX_WINDOW_LINES);
    expect(w.startLineBefore).toBe(10);
    expect(w.startLineAfter).toBe(10);
    expect(w.truncated).toBe(false);
  });

  it("truncates a long add-only run and closes both directions once New_Side is full", () => {
    // idx 0-2 c0..c2, idx 3-42 a0..a39, idx 43-44 c3..c4.
    // Forward takes a0..a27 (New_Side 28); a28 does not fit. Context on either
    // side would also grow New_Side, so the range stays idx 3-30.
    const lines = [...run(ctx, "c", 3), ...run(add, "a", 40), ...run(ctx, "c", 2, 3)];
    expect(buildCodeWindow(hunk(10, 10, lines))).toEqual({
      codeBefore: [],
      // Empty side: the number the next Old_Side line (c3) would have.
      startLineBefore: 13,
      codeAfter: texts("a", 0, 27),
      startLineAfter: 13,
      truncated: true,
      belowMinimum: false,
    });
  });

  it("stops the forward phase at the first line that does not fit", () => {
    // 30 deletes then 2 adds: forward takes d0..d27, d28 overflows Old_Side and
    // ends the forward phase, so the later adds are omitted.
    const lines = [...run(del, "d", 30), ...run(add, "a", 2)];
    expect(buildCodeWindow(hunk(7, 7, lines))).toEqual({
      codeBefore: texts("d", 0, 27),
      codeAfter: [],
      startLineBefore: 7,
      startLineAfter: 7,
      truncated: true,
      belowMinimum: false,
    });
  });

  it("anchors a context-only hunk over Max at its first line", () => {
    const lines = run(ctx, "c", 30);
    expect(buildCodeWindow(hunk(20, 25, lines))).toEqual({
      codeBefore: texts("c", 0, 27),
      codeAfter: texts("c", 0, 27),
      startLineBefore: 20,
      startLineAfter: 25,
      truncated: false,
      belowMinimum: false,
    });
  });
});

describe("buildCodeWindow: start lines (Requirement 11.6)", () => {
  it("uses the header start for an added file with oldStart 0", () => {
    // @@ -0,0 +1,3 @@
    const w = buildCodeWindow(hunk(0, 1, run(add, "a", 3)));
    expect(w.codeBefore).toEqual([]);
    expect(w.startLineBefore).toBe(0);
    expect(w.startLineAfter).toBe(1);
  });

  it("keeps oldStart 0 when an added file is truncated", () => {
    // @@ -0,0 +1,40 @@: range idx 0-27.
    const w = buildCodeWindow(hunk(0, 1, run(add, "a", 40)));
    expect(w.codeBefore).toEqual([]);
    expect(w.codeAfter).toEqual(texts("a", 0, 27));
    expect(w.startLineBefore).toBe(0);
    expect(w.startLineAfter).toBe(1);
    expect(w.truncated).toBe(true);
  });

  it("uses the header start for a deleted file with newStart 0", () => {
    // @@ -1,3 +0,0 @@
    const w = buildCodeWindow(hunk(1, 0, run(del, "d", 3)));
    expect(w.codeBefore).toEqual(texts("d", 0, 2));
    expect(w.codeAfter).toEqual([]);
    expect(w.startLineBefore).toBe(1);
    expect(w.startLineAfter).toBe(0);
  });

  it("offsets each side by its own header start when the window starts mid-hunk", () => {
    // Same shape as the centred case but with different header starts.
    const lines = [...run(ctx, "c", 20), del("old"), add("new"), ...run(ctx, "c", 20, 20)];
    const w = buildCodeWindow(hunk(1, 31, lines));
    expect(w.codeBefore[0]).toBe("c6");
    expect(w.startLineBefore).toBe(7);
    expect(w.startLineAfter).toBe(37);
  });
});

describe("buildCodeWindow: verbatim text (Requirement 11.7)", () => {
  it("preserves leading whitespace, tabs, trailing whitespace, and empty lines", () => {
    const lines = [
      ctx("\tfunction f() {"),
      del("    return 1;  "),
      add("\t\treturn 2;\t"),
      ctx(""),
      ctx("  }   "),
    ];
    const w = buildCodeWindow(hunk(1, 1, lines));
    expect(w.codeBefore).toEqual(["\tfunction f() {", "    return 1;  ", "", "  }   "]);
    expect(w.codeAfter).toEqual(["\tfunction f() {", "\t\treturn 2;\t", "", "  }   "]);
  });
});
