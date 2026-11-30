import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { normalizePath } from "../../src/paths/normalize";

// Paths built from an alphabet biased toward `.`, `/`, `\` so inputs like
// `././a`, `.//a`, and `.\/.//y` show up often, mixed with arbitrary strings
// to cover everything else.
const pathChar = fc.oneof(
  { weight: 4, arbitrary: fc.constantFrom(".", "/", "\\") },
  { weight: 2, arbitrary: fc.constantFrom("a", "b", "x", "y", "e", "n", "v") },
  { weight: 1, arbitrary: fc.string({ minLength: 1, maxLength: 1 }) },
);
const biasedPath = fc
  .array(pathChar, { maxLength: 24 })
  .map((chars) => chars.join(""));
const anyPath = fc.oneof(
  { weight: 3, arbitrary: biasedPath },
  { weight: 1, arbitrary: fc.string() },
);

describe("normalizePath (property)", () => {
  // Feature: core-parser-engine, Property 5: Path normalization is idempotent
  // **Validates: Requirements 2.2**
  it("is idempotent and yields a Normalized_Path", () => {
    fc.assert(
      fc.property(anyPath, (p) => {
        const once = normalizePath(p);

        expect(normalizePath(once)).toBe(once);

        // The output is already in normal form.
        expect(once.includes("\\")).toBe(false);
        expect(once.includes("//")).toBe(false);
        expect(once.startsWith("./")).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});
