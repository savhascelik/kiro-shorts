import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { scoreHunks } from "../../src/diff";
import type { FileDiff, Hunk, HunkLine, LineKind, ScoredHunk, ScoreInput } from "../../src/diff";
import { compareCodeUnits } from "../../src/util/sort";

/** Small path alphabet covering code, test, docs, config, and other files. */
const pathArb = fc.constantFrom(
  "src/a.ts",
  "src/b.ts",
  "lib/util.py",
  "test/a.ts",
  "README.md",
  "package.json",
  "Makefile",
);

/** Messages that trigger the bugfix and refactor rules, or neither. */
const messageArb = fc.constantFrom("fix crash", "refactor parser", "add feature", "", "Bug in X");

/** Line texts including logic tokens and whitespace-only variants. */
const textArb = fc.constantFrom("x", " x", "if (a) {", "return b;", "const f = () => 1;", "// note", "");

const lineArb: fc.Arbitrary<HunkLine> = fc
  .tuple(fc.constantFrom<LineKind>("context", "add", "delete"), textArb)
  .map(([kind, text]) => ({ kind, text }));

/** Builds a fresh Hunk object, consistent with its lines. */
const hunkArb: fc.Arbitrary<Hunk> = fc.array(lineArb, { maxLength: 14 }).map((lines) => ({
  oldStart: 1,
  oldCount: lines.filter((l) => l.kind !== "add").length,
  newStart: 1,
  newCount: lines.filter((l) => l.kind !== "delete").length,
  heading: "",
  lines,
}));

function fileDiffFor(path: string, hunk: Hunk): FileDiff {
  return {
    oldPath: path,
    newPath: path,
    status: "modified",
    isBinary: false,
    patchUnavailable: false,
    hunks: [hunk],
  };
}

/** One input with tiny index ranges so ranking keys tie often. */
const inputArb: fc.Arbitrary<ScoreInput> = fc
  .record({
    commitIndex: fc.nat({ max: 2 }),
    message: messageArb,
    path: pathArb,
    hunkIndex: fc.nat({ max: 2 }),
    hunk: hunkArb,
  })
  .map(({ commitIndex, message, path, hunkIndex, hunk }) => ({
    commitIndex,
    commitMessageFirstLine: message,
    fileDiff: fileDiffFor(path, hunk),
    hunkIndex,
    hunk,
  }));

/**
 * A list of distinct inputs plus repeats of some of them (the same object),
 * shuffled, so fully tied duplicate entries occur.
 */
const inputsArb: fc.Arbitrary<ScoreInput[]> = fc
  .array(inputArb, { maxLength: 20 })
  .chain((base) =>
    base.length === 0
      ? fc.constant(base)
      : fc
          .array(fc.nat({ max: base.length - 1 }), { maxLength: 6 })
          .chain((repeats) => fc.shuffledSubarray([...base, ...repeats.map((i) => base[i]!)], {
            minLength: base.length + repeats.length,
          })),
  );

/** Multiset of Hunk object identities. */
function countByHunk(items: readonly { hunk: Hunk }[]): Map<Hunk, number> {
  const counts = new Map<Hunk, number>();
  for (const item of items) counts.set(item.hunk, (counts.get(item.hunk) ?? 0) + 1);
  return counts;
}

/** Ranking order of Requirement 12.9, without the input-index tie-break. */
function compareKeys(a: ScoredHunk, b: ScoredHunk): number {
  if (a.score !== b.score) return b.score - a.score;
  if (a.commitIndex !== b.commitIndex) return a.commitIndex - b.commitIndex;
  const byPath = compareCodeUnits(a.fileDiff.newPath, b.fileDiff.newPath);
  if (byPath !== 0) return byPath;
  return a.hunkIndex - b.hunkIndex;
}

describe("scoreHunks (property)", () => {
  // Feature: core-parser-engine, Property 13: Scoring ranking is a stable total order
  // **Validates: Requirements 12.10**
  it("returns a sorted permutation of its inputs and re-ranking keeps the order", () => {
    fc.assert(
      fc.property(inputsArb, (inputs) => {
        // Each distinct Hunk object belongs to exactly one input object.
        const inputByHunk = new Map<Hunk, ScoreInput>();
        for (const input of inputs) inputByHunk.set(input.hunk, input);

        const ranked = scoreHunks(inputs);

        // Permutation: same multiset of identities, each entry carrying its input's keys.
        expect(ranked).toHaveLength(inputs.length);
        const inputCounts = countByHunk(inputs);
        const rankedCounts = countByHunk(ranked);
        expect(rankedCounts.size).toBe(inputCounts.size);
        for (const [hunk, count] of inputCounts) expect(rankedCounts.get(hunk)).toBe(count);
        for (const entry of ranked) {
          const source = inputByHunk.get(entry.hunk)!;
          expect(entry.commitIndex).toBe(source.commitIndex);
          expect(entry.fileDiff).toBe(source.fileDiff);
          expect(entry.hunkIndex).toBe(source.hunkIndex);
        }

        // Adjacent pairs follow (score desc, commitIndex asc, newPath, hunkIndex asc).
        for (let i = 1; i < ranked.length; i++) {
          expect(compareKeys(ranked[i - 1]!, ranked[i]!)).toBeLessThanOrEqual(0);
        }

        // Re-ranking the ranked list returns the same order.
        const reInputs: ScoreInput[] = ranked.map((entry) => ({
          commitIndex: entry.commitIndex,
          commitMessageFirstLine: inputByHunk.get(entry.hunk)!.commitMessageFirstLine,
          fileDiff: entry.fileDiff,
          hunkIndex: entry.hunkIndex,
          hunk: entry.hunk,
        }));
        const reranked = scoreHunks(reInputs);
        expect(reranked.map((e) => e.hunk)).toEqual(ranked.map((e) => e.hunk));
        expect(reranked.map((e) => [e.score, e.category])).toEqual(
          ranked.map((e) => [e.score, e.category]),
        );
        for (let i = 0; i < ranked.length; i++) {
          expect(reranked[i]!.hunk).toBe(ranked[i]!.hunk);
        }
      }),
      { numRuns: 100 },
    );
  });
});
