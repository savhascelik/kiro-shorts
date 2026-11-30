import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { REPO_ROOT, listManifests, listSkeletonTsconfigs, parseFrontMatter, splitLines } from "./helpers";

// Sanity tests for the shared workspace test helpers.
// Validates: Requirements 8.3
describe("parseFrontMatter", () => {
  it("parses a flat block and reports the closing line", () => {
    const fm = parseFrontMatter("---\ninclusion: always\n---\n# Title\n");
    expect(fm.data).toEqual({ inclusion: "always" });
    expect(fm.endLine).toBe(3);
  });

  it("handles CRLF endings and strips surrounding quotes", () => {
    const text = '---\r\ninclusion: fileMatch\r\nfileMatchPattern: "apps/web-studio/src/reels/**"\r\n---\r\nBody\r\n';
    expect(parseFrontMatter(text).data).toEqual({
      inclusion: "fileMatch",
      fileMatchPattern: "apps/web-studio/src/reels/**",
    });
  });

  it.each([
    ["no opener on line 1", "\n---\ninclusion: always\n---\n"],
    ["missing closer", "---\ninclusion: always\n"],
    ["malformed line", "---\ninclusion always\n---\n"],
    ["duplicate key", "---\ninclusion: always\ninclusion: fileMatch\n---\n"],
    ["unbalanced quotes", '---\nfileMatchPattern: "apps/**\n---\n'],
    ["empty block", "---\n---\n"],
  ])("rejects %s", (_label, text) => {
    expect(() => parseFrontMatter(text)).toThrow();
  });
});

describe("splitLines", () => {
  it("splits LF and CRLF without a trailing empty line", () => {
    expect(splitLines("a\r\nb\nc\n")).toEqual(["a", "b", "c"]);
  });
});

describe("workspace discovery", () => {
  it("resolves the repo root", () => {
    expect(existsSync(join(REPO_ROOT, "pnpm-workspace.yaml"))).toBe(true);
  });

  it("lists the root and both skeleton manifests", () => {
    const dirs = listManifests().map((m) => m.dir);
    expect(dirs).toEqual(expect.arrayContaining([".", "packages/core-parser", "apps/web-studio"]));
    expect(dirs[0]).toBe(".");
  });

  it("lists the skeleton tsconfigs", () => {
    const paths = listSkeletonTsconfigs().map((t) => t.path);
    expect(paths).toEqual(expect.arrayContaining(["packages/core-parser/tsconfig.json", "apps/web-studio/tsconfig.json"]));
  });
});
