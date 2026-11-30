import { describe, it, expect } from "vitest";
import { buildChangeSetScenes } from "../../src/feed";
import { REDACTION_MASK, redactCommits } from "../../src/redact";
import type { FileDiff, Hunk, HunkLine, ParsedCommit } from "../../src/diff";
import type { Redacted } from "../../src/redact";

const ctx = (text: string): HunkLine => ({ kind: "context", text });
const add = (text: string): HunkLine => ({ kind: "add", text });

function hunk(lines: HunkLine[], newStart = 1): Hunk {
  return {
    oldStart: newStart,
    oldCount: lines.filter((l) => l.kind !== "add").length,
    newStart,
    newCount: lines.filter((l) => l.kind !== "delete").length,
    heading: "",
    lines,
  };
}

/** A `logic` hunk with `changed` added `return` lines. */
function logicHunk(changed: number, tag: string, newStart = 1): Hunk {
  const adds = Array.from({ length: changed }, (_, i) => add(`  return ${tag}${i};`));
  return hunk([ctx("export function f() {"), ...adds, ctx("}")], newStart);
}

function fileDiff(path: string, hunks: Hunk[], extra: Partial<FileDiff> = {}): FileDiff {
  return {
    oldPath: path,
    newPath: path,
    status: "modified",
    isBinary: false,
    patchUnavailable: false,
    hunks,
    ...extra,
  };
}

function redacted(files: FileDiff[], message = "Change set"): Redacted<ParsedCommit> {
  const commit: ParsedCommit = {
    sha: "a".repeat(40),
    parentShas: [],
    authorName: "",
    authorEmail: "",
    authorDate: "",
    message,
    files,
  };
  const [first] = redactCommits([commit]).commits;
  if (first === undefined) throw new Error("redactCommits dropped the commit");
  return first;
}

describe("buildChangeSetScenes", () => {
  it("takes the best hunk of every file before a second hunk of the same file", () => {
    const commit = redacted([
      fileDiff("src/a.ts", [logicHunk(9, "a", 1), logicHunk(8, "b", 40)]),
      fileDiff("src/b.ts", [logicHunk(1, "c")]),
    ]);
    const scenes = buildChangeSetScenes(commit);
    expect(scenes.map((s) => s.path)).toEqual(["src/a.ts", "src/b.ts", "src/a.ts"]);
    expect(scenes.every((s) => s.kind === "code")).toBe(true);
    expect(scenes[0]?.after?.code.join("\n")).toContain("return a0;");
    expect(scenes[2]?.after?.code.join("\n")).toContain("return b0;");
  });

  it("caps the scene count at 3 by default and honours maxScenes", () => {
    const files = ["a", "b", "c", "d", "e"].map((n) => fileDiff(`src/${n}.ts`, [logicHunk(2, n)]));
    const commit = redacted(files);
    expect(buildChangeSetScenes(commit)).toHaveLength(3);
    expect(buildChangeSetScenes(commit, { maxScenes: 1 })).toHaveLength(1);
    expect(buildChangeSetScenes(commit, { maxScenes: 4.9 })).toHaveLength(4);
    expect(buildChangeSetScenes(commit, { maxScenes: -2 })).toEqual([]);
    expect(buildChangeSetScenes(commit, { maxScenes: Number.NaN })).toHaveLength(3);
  });

  it("skips noisy, binary and patch-unavailable files", () => {
    const commit = redacted([
      fileDiff("pnpm-lock.yaml", [logicHunk(5, "lock")]),
      fileDiff("dist/out.js", [logicHunk(5, "dist")]),
      fileDiff("logo.png", [], { isBinary: true }),
      fileDiff("big.ts", [], { patchUnavailable: true }),
      fileDiff("src/kept.ts", [logicHunk(1, "k")]),
    ]);
    expect(buildChangeSetScenes(commit).map((s) => s.path)).toEqual(["src/kept.ts"]);
  });

  it("returns no scenes for a commit without files", () => {
    expect(buildChangeSetScenes(redacted([]))).toEqual([]);
  });

  it("keeps masked secrets masked", () => {
    const token = "ghp_0123456789abcdefghijklmnopqrstuvwxyzAB";
    const commit = redacted([
      fileDiff("src/config.ts", [hunk([ctx("export const config = {"), add(`  token: "${token}",`), ctx("};")])]),
    ]);
    const json = JSON.stringify(buildChangeSetScenes(commit));
    expect(json).not.toContain(token);
    expect(json).toContain(REDACTION_MASK);
  });

  it("is deterministic for identical input", () => {
    const make = (): Redacted<ParsedCommit> =>
      redacted([
        fileDiff("src/a.ts", [logicHunk(3, "a"), logicHunk(2, "b", 30)]),
        fileDiff("src/b.ts", [logicHunk(3, "c")]),
      ]);
    expect(buildChangeSetScenes(make())).toEqual(buildChangeSetScenes(make()));
  });
});
