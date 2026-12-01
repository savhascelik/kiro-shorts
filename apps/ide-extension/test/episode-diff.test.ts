import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readEpisodeDiff, readTreeNumstat } from "../src/host/episode-diff";
import { snapshotTree } from "../src/recorder/tree-snapshot";
import { createTempRepo } from "./temp-git";

let repo: ReturnType<typeof createTempRepo>;
beforeEach(() => {
  repo = createTempRepo("ks-diff-");
});
afterEach(() => rmSync(repo.root, { recursive: true, force: true }));

describe("readEpisodeDiff", () => {
  it("returns the unified diff between two tree snapshots", async () => {
    repo.write("src/a.ts", "export const a = 1;\n");
    const from = snapshotTree(repo.root) ?? "";
    repo.write("src/a.ts", "export const a = 2;\n");
    const to = snapshotTree(repo.root) ?? "";
    const diff = await readEpisodeDiff(repo.root, from, to);
    expect(diff).toContain("diff --git a/src/a.ts b/src/a.ts");
    expect(diff).toContain("-export const a = 1;");
    expect(diff).toContain("+export const a = 2;");
  });

  it("gives an empty diff for identical trees", async () => {
    repo.write("a.txt", "one\n");
    const tree = snapshotTree(repo.root) ?? "";
    expect(await readEpisodeDiff(repo.root, tree, tree)).toBe("");
  });

  it("returns null for invalid hashes without running git", async () => {
    const tree = "a".repeat(40);
    for (const [from, to] of [
      ["deadbeef", tree],
      [tree, "--output=x"],
      [tree.toUpperCase(), tree],
      ["", ""],
    ] as const) {
      expect(await readEpisodeDiff(repo.root, from, to)).toBeNull();
    }
  });

  it("totals the numstat lines, counting binary files as 0 lines", async () => {
    repo.write("a.txt", "one\ntwo\n");
    const from = snapshotTree(repo.root) ?? "";
    repo.write("a.txt", "one\n2\nthree\n");
    repo.write("b.txt", "new\n");
    writeFileSync(join(repo.root, "c.bin"), Buffer.from([0, 1, 2, 0, 255]));
    const to = snapshotTree(repo.root) ?? "";
    expect(await readTreeNumstat(repo.root, from, to)).toEqual({ files: 3, added: 3, removed: 1 });
    expect(await readTreeNumstat(repo.root, to, to)).toEqual({ files: 0, added: 0, removed: 0 });
    expect(await readTreeNumstat(repo.root, "--stat", to)).toBeNull();
    expect(await readTreeNumstat(repo.root, "a".repeat(40), "b".repeat(40))).toBeNull();
  });
  it("returns null when git fails", async () => {
    const plain = mkdtempSync(join(tmpdir(), "ks-plain-"));
    try {
      expect(await readEpisodeDiff(plain, "a".repeat(40), "b".repeat(40))).toBeNull();
      expect(await readEpisodeDiff(repo.root, "a".repeat(40), "b".repeat(40))).toBeNull();
    } finally {
      rmSync(plain, { recursive: true, force: true });
    }
  });
});
