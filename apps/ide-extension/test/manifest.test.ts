// Checks the workspace manifest that the packaging CLI turns into the
// extension's shipping manifest.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface Manifest {
  license?: string;
  publisher?: string;
  main?: string;
  engines?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

const MANIFEST = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as Manifest;
const EXACT = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** [major, minor, patch] of a plain or caret version. */
function versionParts(version: string): number[] {
  return version.replace(/^\^/, "").split(".").map(Number);
}

function compareVersions(a: number[], b: number[]): number {
  for (let i = 0; i < 3; i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

describe("ide-extension manifest", () => {
  it("is MIT licensed and published as savhascelik", () => {
    expect(MANIFEST.license).toBe("MIT");
    expect(MANIFEST.publisher).toBe("savhascelik");
  });

  it("targets VS Code ^1.100.0 with @types/vscode at or below the floor", () => {
    const floor = MANIFEST.engines?.["vscode"];
    expect(floor).toBe("^1.100.0");
    const types = MANIFEST.devDependencies?.["@types/vscode"];
    expect(types).toMatch(EXACT);
    expect(compareVersions(versionParts(types ?? ""), versionParts(floor ?? ""))).toBeLessThanOrEqual(0);
  });

  it("points main into dist/host", () => {
    expect(MANIFEST.main).toMatch(/^\.\/dist\/host\//);
  });

  it("pins every dependency exactly or with workspace:*", () => {
    const all = { ...MANIFEST.dependencies, ...MANIFEST.devDependencies };
    const loose = Object.entries(all).filter(
      ([name, version]) =>
        !EXACT.test(version) && !(version === "workspace:*" && name.startsWith("@kiro-shorts/")),
    );
    expect(loose).toEqual([]);
  });
});
