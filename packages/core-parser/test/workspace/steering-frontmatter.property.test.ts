import { describe, it, expect } from "vitest";
import {
  EXPECTED_STEERING_FILES,
  listSteeringFiles,
  parseFrontMatter,
  splitLines,
} from "./helpers.ts";

describe("steering front-matter structure (property)", () => {
  // Discovered once: every .md file in .kiro/steering/.
  const files = listSteeringFiles();

  it("discovers all expected steering files", () => {
    const names = files.map((f) => f.name);
    for (const expected of EXPECTED_STEERING_FILES) {
      expect(names, `missing .kiro/steering/${expected}`).toContain(expected);
    }
  });

  // Feature: monorepo-foundation, Property 5: Every steering file has a structurally valid front-matter block
  // **Validates: Requirements 8.3**
  it.each(files.map((f) => [f.path, f] as const))(
    "%s has a structurally valid front-matter block",
    (_path, file) => {
      const lines = splitLines(file.text.replace(/^\uFEFF/, ""));

      // Line 1 opens the block.
      expect(lines[0], `${file.path} line 1`).toBe("---");

      // A later line closes the block.
      const closeIndex = lines.indexOf("---", 1);
      expect(closeIndex, `${file.path} closing '---'`).toBeGreaterThan(0);

      // The enclosed block parses, is non-empty, and ends at the first closer.
      let parsed: ReturnType<typeof parseFrontMatter> | undefined;
      expect(() => {
        parsed = parseFrontMatter(file.text);
      }, `${file.path} front-matter parse`).not.toThrow();
      expect(Object.keys(parsed?.data ?? {}).length, `${file.path} keys`).toBeGreaterThan(0);
      expect(parsed?.endLine, `${file.path} endLine`).toBe(closeIndex + 1);
    },
  );
});
