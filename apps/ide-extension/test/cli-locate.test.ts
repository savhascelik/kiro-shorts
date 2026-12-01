import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isFile, locateKiroCli, type LocateInput } from "../src/host/narrator/cli-locate";
function input(overrides: Partial<LocateInput>, present: readonly string[]): LocateInput {
  return {
    env: {},
    platform: "win32",
    home: "C:\\Users\\dev",
    excludeDirs: [],
    exists: (path) => present.includes(path),
    ...overrides,
  };
}
describe("locateKiroCli on Windows", () => {
  it("prefers an absolute PATH entry, then the installer folder", () => {
    const env = { Path: "relative\\bin;C:\\Tools;D:\\Kiro", LOCALAPPDATA: "C:\\Users\\dev\\AppData\\Local" };
    const installer = "C:\\Users\\dev\\AppData\\Local\\Kiro-Cli\\kiro-cli.exe";
    expect(locateKiroCli(input({ env }, ["D:\\Kiro\\kiro-cli.exe", installer]))).toBe("D:\\Kiro\\kiro-cli.exe");
    expect(locateKiroCli(input({ env }, [installer]))).toBe(installer);
    expect(locateKiroCli(input({ env }, ["relative\\bin\\kiro-cli.exe"]))).toBeNull();
  });
  it("skips candidates inside excluded folders, case-insensitively", () => {
    const env = { PATH: "E:\\Repo\\node_modules\\.bin;C:\\Tools" };
    const checked: string[] = [];
    const found = locateKiroCli({
      ...input({ env, excludeDirs: ["e:\\repo"] }, []),
      exists: (path) => {
        checked.push(path);
        return true;
      },
    });
    expect(found).toBe("C:\\Tools\\kiro-cli.exe");
    expect(checked).toEqual(["C:\\Tools\\kiro-cli.exe"]);
  });
  it("checks only .exe candidates", () => {
    const checked: string[] = [];
    const found = locateKiroCli({
      ...input({ env: { PATH: "C:\\Tools" } }, []),
      exists: (path) => {
        checked.push(path);
        return !path.endsWith(".exe");
      },
    });
    expect(found).toBeNull();
    expect(checked.every((path) => path.endsWith(".exe"))).toBe(true);
  });
});
describe("locateKiroCli on POSIX", () => {
  it("uses absolute PATH entries, then ~/.local/bin and the usual folders", () => {
    const base = { platform: "linux", home: "/home/dev", env: { PATH: "bin:/usr/bin:/work/repo/bin" }, excludeDirs: ["/work/repo"] };
    expect(locateKiroCli(input(base, ["/usr/bin/kiro-cli"]))).toBe("/usr/bin/kiro-cli");
    expect(locateKiroCli(input(base, ["/work/repo/bin/kiro-cli", "/home/dev/.local/bin/kiro-cli"]))).toBe("/home/dev/.local/bin/kiro-cli");
    expect(locateKiroCli(input(base, ["/opt/homebrew/bin/kiro-cli"]))).toBe("/opt/homebrew/bin/kiro-cli");
    expect(locateKiroCli(input(base, ["bin/kiro-cli"]))).toBeNull();
  });
});
describe("isFile", () => {
  it("is true only for an existing regular file", () => {
    const dir = mkdtempSync(join(tmpdir(), "ks-locate-"));
    try {
      writeFileSync(join(dir, "kiro-cli.exe"), "");
      expect(isFile(join(dir, "kiro-cli.exe"))).toBe(true);
      expect(isFile(dir)).toBe(false);
      expect(isFile(join(dir, "missing"))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
