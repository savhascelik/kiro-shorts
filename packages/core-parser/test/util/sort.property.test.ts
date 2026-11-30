import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { compareCodeUnits, sortByCodeUnits } from "../../src/util/sort.ts";

/** Count occurrences of each string so permutation checks don't reuse the sort under test. */
function countOf(items: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    counts.set(item, (counts.get(item) ?? 0) + 1);
  }
  return counts;
}

// Mix a tiny alphabet (forces duplicates and shared prefixes) with full
// code-point strings (exercises surrogate pairs and non-ASCII code units).
const stringArb = fc.oneof(
  fc.string({ unit: fc.constantFrom("a", "b", "B", "\u00e9"), maxLength: 3 }),
  fc.string({ unit: "binary", maxLength: 8 }),
);

describe("sortByCodeUnits (property)", () => {
  // Feature: core-parser-engine, Property 13: sort is a stable total order
  // **Validates: Requirements 1.8**
  it("returns an ordered permutation of the input and is idempotent", () => {
    fc.assert(
      fc.property(fc.array(stringArb, { maxLength: 30 }), (items) => {
        const snapshot = [...items];
        const sorted = sortByCodeUnits(items);

        // Non-mutating.
        expect(items).toEqual(snapshot);

        // Permutation: same length and same multiset of elements.
        expect(sorted).toHaveLength(items.length);
        expect(countOf(sorted)).toEqual(countOf(items));

        // Ordered: every adjacent pair is non-decreasing in Code_Unit_Order.
        for (let i = 1; i < sorted.length; i++) {
          expect(compareCodeUnits(sorted[i - 1]!, sorted[i]!)).not.toBe(1);
        }

        // Idempotent: sorting the sorted list yields the identical list.
        expect(sortByCodeUnits(sorted)).toEqual(sorted);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: core-parser-engine, Property 13: sort is a stable total order
  // **Validates: Requirements 1.8**
  it("keeps input order for items with equal keys", () => {
    fc.assert(
      fc.property(fc.array(stringArb, { maxLength: 30 }), (keys) => {
        const items = keys.map((key, index) => ({ key, index }));
        const sorted = sortByCodeUnits(items, (item) => item.key);

        expect(sorted.map((item) => item.key)).toEqual(sortByCodeUnits(keys));
        for (let i = 1; i < sorted.length; i++) {
          const prev = sorted[i - 1]!;
          const curr = sorted[i]!;
          if (prev.key === curr.key) {
            expect(prev.index).toBeLessThan(curr.index);
          }
        }

        // Re-sorting the keyed result is the identity.
        expect(sortByCodeUnits(sorted, (item) => item.key)).toEqual(sorted);
      }),
      { numRuns: 100 },
    );
  });
});
