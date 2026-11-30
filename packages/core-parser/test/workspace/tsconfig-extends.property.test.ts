// Feature: monorepo-foundation, Property 3: Every skeleton tsconfig extends the base config
// **Validates: Requirements 3.5**
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { normalize, resolve } from "node:path";
import { listSkeletonTsconfigs, REPO_ROOT, type TsconfigEntry } from "./helpers.ts";

/** Normalise a path for comparison; Windows paths are case-insensitive. */
function canonical(p: string): string {
  const n = normalize(p);
  return process.platform === "win32" ? n.toLowerCase() : n;
}

const BASE_CONFIG = canonical(resolve(REPO_ROOT, "tsconfig.base.json"));
const tsconfigs = listSkeletonTsconfigs();

/** Resolve the `extends` field of a tsconfig against its own directory. */
function resolvedExtends(entry: TsconfigEntry): string {
  const ext = entry.json.extends;
  expect(typeof ext, `${entry.path} extends should be a string`).toBe("string");
  return canonical(resolve(entry.absDir, ext as string));
}

describe("Property 3: Every skeleton tsconfig extends the base config", () => {
  it("finds at least the core-parser and web-studio tsconfigs", () => {
    expect(tsconfigs.length).toBeGreaterThanOrEqual(2);
    const paths = tsconfigs.map((t) => t.path);
    expect(paths).toContain("packages/core-parser/tsconfig.json");
    expect(paths).toContain("apps/web-studio/tsconfig.json");
  });

  it.each(tsconfigs.map((t) => [t.path, t] as const))(
    "%s extends <root>/tsconfig.base.json",
    (_path, entry) => {
      expect(resolvedExtends(entry)).toBe(BASE_CONFIG);
    },
  );

  it("holds for any skeleton tsconfig drawn from the workspace", () => {
    fc.assert(
      fc.property(fc.constantFrom(...tsconfigs), (entry) => {
        expect(resolvedExtends(entry), `${entry.path} extends`).toBe(BASE_CONFIG);
      }),
      { numRuns: 100 },
    );
  });
});
