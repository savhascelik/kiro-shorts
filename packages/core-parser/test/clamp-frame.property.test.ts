import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { clampFrame } from "../src/index.ts";

describe("clampFrame (property)", () => {
  // Feature: monorepo-foundation, Property 7: clampFrame stays in range and is idempotent
  // **Validates: Requirements 4.2, 4.7**
  it("returns an integer in [0, totalFrames - 1] and is idempotent", () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer({ min: 1 }), (frame, totalFrames) => {
        const result = clampFrame(frame, totalFrames);

        // Range: an integer within [0, totalFrames - 1].
        expect(Number.isInteger(result)).toBe(true);
        expect(result).toBeGreaterThanOrEqual(0);
        expect(result).toBeLessThanOrEqual(totalFrames - 1);

        // Idempotence: clamping an already-clamped index is the identity.
        expect(clampFrame(result, totalFrames)).toBe(result);
      }),
      { numRuns: 100 },
    );
  });
});
