import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { EXPECTED_STEERING_FILES, listSteeringFiles, splitLines } from "./helpers.ts";

/** Maximum number of lines a steering file may contain. */
const MAX_STEERING_LINES = 250;

describe("steering file line limit (property)", () => {
  // Discovered once: every .md file currently in .kiro/steering/.
  const steeringFiles = listSteeringFiles();

  it("discovers all expected steering files", () => {
    const names = steeringFiles.map((f) => f.name);
    for (const expected of EXPECTED_STEERING_FILES) {
      expect(names, `missing .kiro/steering/${expected}`).toContain(expected);
    }
  });

  // Feature: monorepo-foundation, Property 6: Every steering file is within the line limit
  // **Validates: Requirements 8.4**
  it(`every steering file has ${MAX_STEERING_LINES} lines or fewer`, () => {
    fc.assert(
      fc.property(fc.constantFrom(...steeringFiles), (file) => {
        const lineCount = splitLines(file.text).length;
        expect(lineCount, `${file.path} has ${lineCount} lines`).toBeLessThanOrEqual(
          MAX_STEERING_LINES,
        );
      }),
      { numRuns: 100 },
    );
  });
});
