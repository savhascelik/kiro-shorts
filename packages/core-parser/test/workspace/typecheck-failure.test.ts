// Integration test: the root-installed TypeScript compiler, run in no-emit mode
// against a project that extends the base tsconfig, fails on a type error and
// reports the offending file and line.
// Validates: Requirements 5.12, 6.3
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { REPO_ROOT, readJson, repoPath } from "./helpers.ts";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const FIXTURE_FILE = "bad.ts";
const ERROR_LINE = 2;

/** Absolute path to the JS entry of the root-installed `tsc` bin (avoids `.cmd` shims on Windows). */
function resolveTscEntry(): string {
  const manifest = readJson<{ bin?: string | Record<string, string> }>(
    "node_modules/typescript/package.json",
  );
  const bin = typeof manifest.bin === "string" ? manifest.bin : manifest.bin?.tsc;
  if (!bin) throw new Error("node_modules/typescript/package.json has no 'tsc' bin entry");
  return join(repoPath("node_modules/typescript"), bin);
}

describe("typecheck failure", () => {
  let fixtureDir = "";

  beforeAll(() => {
    fixtureDir = mkdtempSync(join(HERE, ".tmp-typecheck-"));
    const baseConfig = relative(fixtureDir, repoPath("tsconfig.base.json")).split("\\").join("/");
    writeFileSync(
      join(fixtureDir, "tsconfig.json"),
      JSON.stringify(
        {
          extends: baseConfig,
          compilerOptions: { types: [], noEmit: true },
          include: [FIXTURE_FILE],
        },
        null,
        2,
      ),
    );
    writeFileSync(
      join(fixtureDir, FIXTURE_FILE),
      `// Deliberate type error on line ${ERROR_LINE}.\nexport const n: number = "not a number";\n`,
    );
  });

  afterAll(() => {
    if (fixtureDir) rmSync(fixtureDir, { recursive: true, force: true });
  });

  it(
    "exits non-zero and reports the fixture path and line number",
    () => {
      const result = spawnSync(
        process.execPath,
        [resolveTscEntry(), "--noEmit", "-p", join(fixtureDir, "tsconfig.json")],
        { cwd: REPO_ROOT, encoding: "utf8" },
      );

      expect(result.error).toBeUndefined();
      expect(result.status).not.toBe(0);
      expect(result.status).not.toBeNull();

      const output = `${result.stdout}\n${result.stderr}`.split("\\").join("/");
      const fixtureDirName = fixtureDir.split(/[\\/]/).pop() ?? "";
      expect(output).toContain(`${fixtureDirName}/${FIXTURE_FILE}`);
      // Covers both `bad.ts(2,8)` and `bad.ts:2:8` diagnostic formats.
      expect(output).toMatch(new RegExp(`${FIXTURE_FILE.replace(".", "\\.")}(?:\\(${ERROR_LINE},|:${ERROR_LINE}:)`));
    },
    60_000,
  );
});
