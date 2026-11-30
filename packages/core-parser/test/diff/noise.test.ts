import { describe, expect, it } from "vitest";
import { isNoisyFileDiff, isNoisyPath } from "../../src/diff/noise";
import type { FileDiff } from "../../src/diff/types";

describe("isNoisyPath", () => {
  // Requirement 10.1: lockfile Basenames at any depth.
  it.each([
    "pnpm-lock.yaml",
    "package-lock.json",
    "apps/web-studio/pnpm-lock.yaml",
    "packages/core-parser/package-lock.json",
  ])("classifies lockfile %s as noisy", (path) => {
    expect(isNoisyPath(path)).toBe(true);
  });

  // Requirement 10.2: a directory segment exactly equal to `dist`.
  it.each([
    "dist/a.js",
    "packages/x/dist/a.js",
    "a/dist/b/c.ts",
    "dist/nested/dist/a.js",
  ])("classifies build output %s as noisy", (path) => {
    expect(isNoisyPath(path)).toBe(true);
  });

  // Requirement 10.3: Basename ends with `.min.js`.
  it.each(["app.min.js", "public/vendor/jquery.min.js"])(
    "classifies minified bundle %s as noisy",
    (path) => {
      expect(isNoisyPath(path)).toBe(true);
    },
  );

  // Requirement 10.4: `.env*` Basenames, case-insensitive.
  it.each([
    ".env",
    ".env.local",
    ".env.production",
    "config/.env",
    ".ENV",
    ".Env.Local",
    ".envrc",
  ])("classifies env file %s as noisy", (path) => {
    expect(isNoisyPath(path)).toBe(true);
  });

  // Requirement 10.7: normalizePath runs before matching.
  it.each([
    "packages\\x\\dist\\a.js",
    "./dist/a.js",
    ".\\dist\\a.js",
    "packages//x//pnpm-lock.yaml",
    "./config/.env",
  ])("normalizes %s before matching", (path) => {
    expect(isNoisyPath(path)).toBe(true);
  });

  // Requirement 10.2, 10.4, 10.5: paths matching no rule are not noisy.
  it.each([
    "distribution/a.js",
    "my-dist/a.js",
    "a/dist",
    "dist",
    "src/dist.ts",
    ".env.example",
    ".ENV.EXAMPLE",
    "config/.Env.Example",
    "src/env.ts",
    "a.env",
    "app.min.ts",
    "app.js",
    "pnpm-lock.yml",
    "my-package-lock.json",
    "Dist/a.js",
    "DIST/a.js",
    "PNPM-LOCK.YAML",
    "Package-Lock.json",
    "app.MIN.JS",
    "src/index.ts",
  ])("classifies %s as not noisy", (path) => {
    expect(isNoisyPath(path)).toBe(false);
  });
});

function fileDiff(oldPath: string, newPath: string): FileDiff {
  return {
    oldPath,
    newPath,
    status: oldPath === newPath ? "modified" : "renamed",
    isBinary: false,
    patchUnavailable: false,
    hunks: [],
  };
}

// Requirement 10.6 helper: noisy when either side is a Noisy_File.
describe("isNoisyFileDiff", () => {
  it.each([
    ["dist/a.js", "src/a.js", true],
    ["src/a.js", "dist/a.js", true],
    [".env", ".env.local", true],
    ["pnpm-lock.yaml", "pnpm-lock.yaml", true],
    ["src/a.ts", "src/b.ts", false],
    [".env.example", "docs/.env.example", false],
  ] as const)("oldPath %s, newPath %s ⇒ %s", (oldPath, newPath, expected) => {
    expect(isNoisyFileDiff(fileDiff(oldPath, newPath))).toBe(expected);
  });
});
