import { describe, expect, it } from "vitest";
import { basename, isEnvFile, normalizePath } from "../../src/paths/normalize";

// Requirement 2.1: normalizePath returns the Normalized_Path of its input.
describe("normalizePath", () => {
  it("converts Windows backslashes to forward slashes", () => {
    expect(normalizePath("packages\\core-parser\\src\\index.ts")).toBe(
      "packages/core-parser/src/index.ts",
    );
    expect(normalizePath("C:\\repo\\a.ts")).toBe("C:/repo/a.ts");
  });

  it("collapses mixed and repeated separators", () => {
    expect(normalizePath("a//b///c")).toBe("a/b/c");
    expect(normalizePath("a\\\\b\\/c")).toBe("a/b/c");
    expect(normalizePath("//x")).toBe("/x");
    expect(normalizePath("a/")).toBe("a/");
  });

  it("strips every leading ./ prefix", () => {
    expect(normalizePath("./a/b.ts")).toBe("a/b.ts");
    expect(normalizePath("././a")).toBe("a");
    expect(normalizePath(".//a")).toBe("a");
    expect(normalizePath(".\\a\\b")).toBe("a/b");
    expect(normalizePath("./")).toBe("");
  });

  it("leaves non-leading ./ segments and dot-prefixed names alone", () => {
    expect(normalizePath("/./a")).toBe("/./a");
    expect(normalizePath("a/./b")).toBe("a/./b");
    expect(normalizePath("../a")).toBe("../a");
    expect(normalizePath(".kiro/steering/x.md")).toBe(".kiro/steering/x.md");
  });

  it("returns already normalized paths and the empty string unchanged", () => {
    expect(normalizePath("src/index.ts")).toBe("src/index.ts");
    expect(normalizePath("")).toBe("");
  });
});

describe("basename", () => {
  it("returns the last /-separated segment", () => {
    expect(basename("a/b/c.ts")).toBe("c.ts");
    expect(basename("c.ts")).toBe("c.ts");
    expect(basename("a/b/")).toBe("");
    expect(basename(normalizePath("apps\\web\\.env"))).toBe(".env");
  });
});

describe("isEnvFile", () => {
  it("matches .env and .env.* basenames case-insensitively", () => {
    expect(isEnvFile(".env")).toBe(true);
    expect(isEnvFile(".ENV")).toBe(true);
    expect(isEnvFile(".env.local")).toBe(true);
    expect(isEnvFile(".env.example")).toBe(true);
    expect(isEnvFile(".Env.Example")).toBe(true);
    expect(isEnvFile("apps/web/.env.production")).toBe(true);
  });

  it("normalizes Windows and ./-prefixed inputs first", () => {
    expect(isEnvFile("x\\.env.example")).toBe(true);
    expect(isEnvFile(".\\apps\\.env")).toBe(true);
    expect(isEnvFile("./.env")).toBe(true);
  });

  it("rejects names that are not Env_Files", () => {
    expect(isEnvFile(".envrc")).toBe(false);
    expect(isEnvFile("env")).toBe(false);
    expect(isEnvFile("a.env")).toBe(false);
    expect(isEnvFile("a/.env/b")).toBe(false);
    expect(isEnvFile("")).toBe(false);
  });
});
