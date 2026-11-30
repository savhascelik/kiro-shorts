import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { diffTrees, snapshotTree } from "../src/recorder/tree-snapshot";
let repo: string;
function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "ks-git-"));
  git("init", "-q");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "test");
  git("config", "core.autocrlf", "false");
  git("config", "commit.gpgsign", "false");
  writeFileSync(join(repo, "a.txt"), "one\n");
  git("add", "a.txt");
  git("commit", "-q", "-m", "init");
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));
describe("snapshotTree", () => {
  it("is stable for an unchanged tree and changes after an edit", () => {
    const first = snapshotTree(repo);
    expect(first).toMatch(/^[0-9a-f]{40,64}$/);
    expect(snapshotTree(repo)).toBe(first);
    writeFileSync(join(repo, "a.txt"), "two\n");
    writeFileSync(join(repo, "b.txt"), "new\n");
    const second = snapshotTree(repo);
    expect(second).not.toBe(first);
    expect(diffTrees(repo, first ?? "", second ?? "")).toEqual([
      { status: "M", path: "a.txt" },
      { status: "A", path: "b.txt" },
    ]);
  });
  it("never touches the user's index", () => {
    writeFileSync(join(repo, "c.txt"), "untracked\n");
    snapshotTree(repo);
    expect(git("diff", "--cached", "--name-only")).toBe("");
    expect(git("status", "--porcelain")).toContain("?? c.txt");
  });
  it("gives the same hash as a snapshot from an empty index", () => {
    writeFileSync(join(repo, "a.txt"), "staged\n");
    git("add", "a.txt");
    writeFileSync(join(repo, "a.txt"), "working tree\n");
    writeFileSync(join(repo, "d.txt"), "untracked\n");
    const emptyIndex = join(tmpdir(), `ks-empty-${process.pid}.index`);
    const env = { ...process.env, GIT_INDEX_FILE: emptyIndex };
    let unseeded: string;
    try {
      execFileSync("git", ["add", "-A", "."], { cwd: repo, env, stdio: "ignore" });
      unseeded = execFileSync("git", ["write-tree"], { cwd: repo, env, encoding: "utf8" }).trim();
    } finally {
      rmSync(emptyIndex, { force: true });
    }
    expect(snapshotTree(repo)).toBe(unseeded);
    expect(git("diff", "--cached", "--name-only")).toBe("a.txt\n");
  });
  it("returns null outside a repository and [] for bad hashes", () => {
    const plain = mkdtempSync(join(tmpdir(), "ks-plain-"));
    try {
      expect(snapshotTree(plain)).toBeNull();
    } finally {
      rmSync(plain, { recursive: true, force: true });
    }
    expect(diffTrees(repo, "deadbeef", "cafebabe")).toEqual([]);
  });
});
