import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  EXPECTED_STEERING_FILES,
  listSteeringFiles,
  parseFrontMatter,
  type ExpectedSteeringFile,
} from "./helpers.ts";

/** Required front-matter for each steering file, keyed by file name. */
const EXPECTED_FRONT_MATTER: Record<ExpectedSteeringFile, Record<string, string>> = {
  "product.md": { inclusion: "always" },
  "tech.md": { inclusion: "always" },
  "structure.md": { inclusion: "always" },
  "reel-rendering.md": {
    inclusion: "fileMatch",
    fileMatchPattern: "apps/web-studio/src/reels/**",
  },
};

describe("steering inclusion modes (property)", () => {
  // Discovered once from .kiro/steering/.
  const steeringFiles = listSteeringFiles();
  const byName = new Map(steeringFiles.map((f) => [f.name, f]));

  it.each(EXPECTED_STEERING_FILES)("%s exists in .kiro/steering/", (name) => {
    expect(byName.has(name), `.kiro/steering/${name} exists`).toBe(true);
  });

  // Feature: monorepo-foundation, Property 4: Every steering file declares the correct inclusion mode
  // **Validates: Requirements 8.1, 8.2**
  it("every steering file declares exactly its required inclusion front-matter", () => {
    fc.assert(
      fc.property(fc.constantFrom(...EXPECTED_STEERING_FILES), (name) => {
        const file = byName.get(name);
        expect(file, `.kiro/steering/${name} exists`).toBeDefined();
        const { data } = parseFrontMatter(file!.text);
        expect(data, `${name} front-matter`).toEqual(EXPECTED_FRONT_MATTER[name]);
      }),
      { numRuns: 100 },
    );
  });
});
