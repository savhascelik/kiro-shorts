import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { listManifests, readText, splitLines } from "./helpers.ts";

describe("workspace license consistency (property)", () => {
  // Discovered once: root package.json plus every packages/* and apps/* manifest.
  const manifests = listManifests();

  it("discovers at least the root, core-parser and web-studio manifests", () => {
    expect(manifests.length).toBeGreaterThanOrEqual(3);
    const paths = manifests.map((m) => m.path);
    expect(paths).toContain("package.json");
    expect(paths).toContain("packages/core-parser/package.json");
    expect(paths).toContain("apps/web-studio/package.json");
  });

  it("LICENSE file declares the MIT License", () => {
    expect(splitLines(readText("LICENSE"))[0]?.trim()).toBe("MIT License");
  });

  // Feature: monorepo-foundation, Property 1: License consistency across all manifests
  // **Validates: Requirements 2.1, 4.1, 5.1, 7.3**
  it('every workspace manifest declares license "MIT"', () => {
    fc.assert(
      fc.property(fc.constantFrom(...manifests), (manifest) => {
        expect(manifest.json.license, `${manifest.path} license`).toBe("MIT");
      }),
      { numRuns: 100 },
    );
  });
});
