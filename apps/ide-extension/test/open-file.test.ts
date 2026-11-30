import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openEpisodeFile, resolveEpisodeFile } from "../src/host/open-file";
import { resetStub, shownDocuments, shownMessages } from "./vscode-stub";

let base: string;
let root: string;
beforeEach(() => {
  resetStub();
  base = realpathSync.native(mkdtempSync(join(tmpdir(), "ks-open-")));
  root = join(base, "work");
  mkdirSync(join(root, "src"), { recursive: true });
  writeFileSync(join(root, "src", "a.ts"), "one\ntwo\nthree\n");
  writeFileSync(join(base, "outside.txt"), "secret\n");
  writeFileSync(join(base, "work-sibling.txt"), "x\n");
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe("resolveEpisodeFile", () => {
  it("resolves a relative file inside the folder", () => {
    expect(resolveEpisodeFile(root, "src/a.ts")).toBe(join(root, "src", "a.ts"));
    expect(resolveEpisodeFile(root, "src\\a.ts")).toBe(join(root, "src", "a.ts"));
  });

  it("refuses absolute paths, '..', NUL, paths outside the folder and non-files", () => {
    for (const bad of [
      join(root, "src", "a.ts"),
      "/etc/passwd",
      "C:\\Windows\\win.ini",
      "\\\\server\\share\\a.ts",
      "../outside.txt",
      "src/../../outside.txt",
      "src\\..\\..\\outside.txt",
      "src/a.ts\0.png",
      "",
      ".",
      "src",
      "src/missing.ts",
    ]) {
      expect(resolveEpisodeFile(root, bad)).toBeNull();
    }
  });
});

describe("openEpisodeFile", () => {
  it("opens a valid file at the given line", async () => {
    await openEpisodeFile(root, "src/a.ts", 3);
    expect(shownDocuments).toHaveLength(1);
    expect(shownDocuments[0]?.uri.fsPath).toBe(join(root, "src", "a.ts"));
    expect(shownDocuments[0]?.options?.preview).toBe(true);
    expect(shownDocuments[0]?.options?.selection?.start).toEqual({ line: 2, character: 0 });
    expect(shownDocuments[0]?.options?.selection?.end).toEqual({ line: 2, character: 0 });
  });

  it("opens at the top when the line is null", async () => {
    await openEpisodeFile(root, "src/a.ts", null);
    expect(shownDocuments[0]?.options?.selection).toBeUndefined();
  });

  it("tells the user when the file no longer exists and opens nothing", async () => {
    await openEpisodeFile(root, "../outside.txt", 1);
    await openEpisodeFile(root, "src/missing.ts", 1);
    expect(shownDocuments).toEqual([]);
    expect(shownMessages).toEqual([
      "Kiro Shorts: ../outside.txt no longer exists.",
      "Kiro Shorts: src/missing.ts no longer exists.",
    ]);
  });
});
