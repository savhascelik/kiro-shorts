/**
 * Unit tests for the Redaction_Pipeline (`redactCommits`, `redactKiroFiles`).
 *
 * Validates: Requirements 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 20.7
 */
import { describe, expect, it } from "vitest";
import {
  PEM_BLOCK_SPANS_LINE_KINDS,
  REDACTION_MASK,
  redactCommits,
  redactKiroFiles,
} from "../../src/redact";
import { parseUnifiedDiff, printUnifiedDiff } from "../../src/diff";
import type { FileDiff, Hunk, HunkLine, ParsedCommit } from "../../src/diff";

const M = REDACTION_MASK;
const UNTERMINATED = "unterminated-pem-block";

// PEM markers and tokens are assembled at runtime so no literal secret shape
// appears in the source file.
const BEGIN = "-----BEGIN " + "RSA PRIVATE KEY-----";
const END = "-----END " + "RSA PRIVATE KEY-----";
const BODY = "MIIBOgIBAAJBAKj34GkxFhD90vcNLYLInFEX6Ppy1tPf9Cnzj4p4WGeKLs1Pt8Qu";
const SK = "sk-" + "a1B2_c3-".repeat(3);

const ctx = (text: string): HunkLine => ({ kind: "context", text });
const add = (text: string): HunkLine => ({ kind: "add", text });
const del = (text: string): HunkLine => ({ kind: "delete", text });

/** A Hunk whose header counts match its lines. */
function hunk(lines: HunkLine[], heading = ""): Hunk {
  return {
    oldStart: 1,
    oldCount: lines.filter((l) => l.kind !== "add").length,
    newStart: 1,
    newCount: lines.filter((l) => l.kind !== "delete").length,
    heading,
    lines,
  };
}

/** A modified (or `status`) File_Diff at `path` with the given hunks. */
function file(path: string, hunks: Hunk[], status: FileDiff["status"] = "modified"): FileDiff {
  return {
    oldPath: path,
    newPath: path,
    status,
    isBinary: false,
    patchUnavailable: false,
    hunks,
  };
}

/** A clean one-line change at `path`. */
function cleanFile(path: string): FileDiff {
  return file(path, [hunk([del("a"), add("b")])]);
}

/** A File_Diff whose old side holds an Unterminated_PEM_Block. */
function failingFile(path: string): FileDiff {
  return file(path, [hunk([del(BEGIN), add("x")])]);
}

function commit(sha: string, files: FileDiff[], message = "change"): ParsedCommit {
  return {
    sha,
    parentShas: ["p".repeat(40)],
    authorName: "Ada Example",
    authorEmail: "ada@example.com",
    authorDate: "2026-01-01T00:00:00Z",
    message,
    files,
  };
}

/** Redacts one File_Diff in its own commit and returns the commit's files. */
function redactOne(f: FileDiff) {
  return redactCommits([commit("a".repeat(40), [f])]);
}

describe("redactCommits: Noisy_File drop (20.2)", () => {
  it("drops Noisy_Files on either path with no Exclusion_Record", () => {
    const renamedIntoDist: FileDiff = {
      ...cleanFile("src/x.ts"),
      newPath: "dist/x.js",
      status: "renamed",
    };
    const result = redactCommits([
      commit("a".repeat(40), [
        cleanFile("pnpm-lock.yaml"),
        cleanFile("src/a.ts"),
        renamedIntoDist,
        // Would fail redaction, but noisy files are dropped before redaction.
        failingFile(".env"),
        failingFile("web/app.min.js"),
      ]),
    ]);
    expect(result.commits[0]?.files.map((f) => f.newPath)).toEqual(["src/a.ts"]);
    expect(result.exclusions).toEqual([]);
  });
});

describe("redactCommits: message, heading, and side redaction (20.2)", () => {
  it("redacts the commit message without a path", () => {
    const result = redactCommits([
      commit("a".repeat(40), [], `rotate creds\n\nAPI_TOKEN=${SK}\nPORT=8080`),
    ]);
    // PORT is not a Sensitive_Name, so it is masked only for an Env_File path.
    expect(result.commits[0]?.message).toBe(`rotate creds\n\nAPI_TOKEN=${M}\nPORT=8080`);
    expect(result.exclusions).toEqual([]);
  });

  it("redacts hunk headings", () => {
    const result = redactOne(file("src/a.ts", [hunk([ctx("x")], `const k = "${SK}";`)]));
    expect(result.commits[0]?.files[0]?.hunks[0]?.heading).toBe(`const k = "${M}";`);
  });

  it("redacts both sides of a hunk with the newPath (Env_File rules on .env.example)", () => {
    const lines = [ctx("# sample"), del("PORT=3000"), add("PORT=4000"), ctx("HOST=localhost")];
    const env = redactOne(file("config/.env.example", [hunk(lines)]));
    expect(env.commits[0]?.files[0]?.hunks[0]?.lines).toEqual([
      ctx("# sample"),
      del(`PORT=${M}`),
      add(`PORT=${M}`),
      ctx(`HOST=${M}`),
    ]);
    // The same lines in a non-Env_File keep their non-sensitive values.
    const ts = redactOne(file("config/settings.ts", [hunk(lines)]));
    expect(ts.commits[0]?.files[0]?.hunks[0]?.lines).toEqual(lines);
  });

  it("uses the oldPath for deleted files", () => {
    const deleted: FileDiff = {
      ...file(".env.example", [hunk([del("PORT=3000")])], "deleted"),
      newPath: "/dev/null",
    };
    const result = redactOne(deleted);
    expect(result.commits[0]?.files[0]?.hunks[0]?.lines).toEqual([del(`PORT=${M}`)]);
  });

  it("uses the normalized newPath for Env_File detection and records", () => {
    const f = file(".\\config\\\\.env.example", [hunk([add("PORT=1")]), hunk([del(BEGIN)])]);
    const result = redactOne(f);
    expect(result.exclusions).toEqual([
      { segmentKind: "file-diff", path: "config/.env.example", reason: UNTERMINATED },
    ]);
  });

  it("copies author fields, SHAs, paths, and flags unchanged", () => {
    const f: FileDiff = {
      oldPath: "src\\old.ts",
      newPath: "./src/new.ts",
      status: "renamed",
      isBinary: false,
      patchUnavailable: false,
      hunks: [hunk([del("a"), add("b")])],
    };
    const c = commit("c".repeat(40), [f]);
    const out = redactCommits([c]).commits[0];
    expect(out).toEqual(c);
  });
});

describe("redactCommits: PEM_Block in one line kind collapses (20.3)", () => {
  it("collapses add lines into one add line, decrements newCount, and round-trips", () => {
    const text = [
      "diff --git a/keys/id.txt b/keys/id.txt",
      "index 1111111..2222222 100644",
      "--- a/keys/id.txt",
      "+++ b/keys/id.txt",
      "@@ -1,1 +1,4 @@",
      " keep",
      `+data: ${BEGIN}`,
      `+${BODY}`,
      `+${END}`,
      "\\ No newline at end of file",
      "",
    ].join("\n");
    const parsed = parseUnifiedDiff(text);
    expect(parsed.issues).toEqual([]);
    const result = redactCommits([commit("a".repeat(40), parsed.files)]);
    expect(result.exclusions).toEqual([]);
    const out = result.commits[0]?.files[0];
    expect(out?.hunks[0]).toEqual({
      oldStart: 1,
      oldCount: 1,
      newStart: 1,
      newCount: 2,
      heading: "",
      lines: [ctx("keep"), { kind: "add", text: `data: ${M}`, noNewlineAtEof: true }],
    });
    // The redacted model still prints and re-parses to itself.
    const files = result.commits[0]?.files ?? [];
    const reparsed = parseUnifiedDiff(printUnifiedDiff(files));
    expect(reparsed.issues).toEqual([]);
    expect(reparsed.files).toEqual(files);
    expect(printUnifiedDiff(files)).not.toContain(BODY);
  });

  it("places the collapsed delete line at the block start and keeps interleaved add lines", () => {
    const lines = [ctx("top"), del(BEGIN), add("rotated"), del(BODY), del(END), ctx("bottom")];
    const result = redactOne(file("keys/id.txt", [hunk(lines)]));
    expect(result.exclusions).toEqual([]);
    expect(result.commits[0]?.files[0]?.hunks[0]).toEqual({
      oldStart: 1,
      oldCount: 3,
      newStart: 1,
      newCount: 3,
      heading: "",
      lines: [ctx("top"), del(M), add("rotated"), ctx("bottom")],
    });
  });

  it("collapses a block made only of context lines on both sides", () => {
    const lines = [ctx(BEGIN), ctx(BODY), ctx(END), add("new")];
    const result = redactOne(file("keys/id.txt", [hunk(lines)]));
    expect(result.exclusions).toEqual([]);
    expect(result.commits[0]?.files[0]?.hunks[0]).toMatchObject({
      oldCount: 1,
      newCount: 2,
      lines: [ctx(M), add("new")],
    });
  });
});

describe("redactCommits: PEM_Block across line kinds (20.4, 20.5)", () => {
  it("excludes the File_Diff when a block spans context and delete lines", () => {
    const bad = file("keys/a.txt", [hunk([ctx(BEGIN), del(BODY), ctx(END)])]);
    const result = redactCommits([commit("a".repeat(40), [bad, cleanFile("src/ok.ts")])]);
    expect(result.commits[0]?.files.map((f) => f.newPath)).toEqual(["src/ok.ts"]);
    expect(result.exclusions).toEqual([
      { segmentKind: "file-diff", path: "keys/a.txt", reason: PEM_BLOCK_SPANS_LINE_KINDS },
    ]);
  });

  it("excludes the File_Diff when a block spans context and add lines", () => {
    const result = redactOne(file("keys/a.txt", [hunk([ctx(BEGIN), add(BODY), ctx(END)])]));
    expect(result.commits[0]?.files).toEqual([]);
    expect(result.exclusions).toEqual([
      { segmentKind: "file-diff", path: "keys/a.txt", reason: PEM_BLOCK_SPANS_LINE_KINDS },
    ]);
  });

  it("fails as unterminated when begin and end markers sit only on opposite sides", () => {
    const result = redactOne(file("keys/a.txt", [hunk([del(BEGIN), del(BODY), add(END)])]));
    expect(result.commits[0]?.files).toEqual([]);
    expect(result.exclusions).toEqual([
      { segmentKind: "file-diff", path: "keys/a.txt", reason: UNTERMINATED },
    ]);
  });
});

describe("redactCommits: failed Content_Segment exclusion (20.5, 20.6)", () => {
  it("drops the whole File_Diff with exactly one record carrying the first failure", () => {
    const f = file("src/multi.ts", [
      hunk([del("clean"), add("also clean")]),
      hunk([ctx(BEGIN), del(BODY), ctx(END)]), // spans kinds
      hunk([ctx("x")], `heading ${BEGIN}`), // unterminated heading
    ]);
    const result = redactOne(f);
    expect(result.commits[0]?.files).toEqual([]);
    expect(result.exclusions).toEqual([
      { segmentKind: "file-diff", path: "src/multi.ts", reason: PEM_BLOCK_SPANS_LINE_KINDS },
    ]);
  });

  it("checks the heading before the sides", () => {
    const f = file("src/h.ts", [hunk([ctx(BEGIN), del(BODY), ctx(END)], `h ${BEGIN}`)]);
    expect(redactOne(f).exclusions).toEqual([
      { segmentKind: "file-diff", path: "src/h.ts", reason: UNTERMINATED },
    ]);
  });

  it("empties a failing commit message and keeps the clean File_Diffs", () => {
    const sha = "d".repeat(40);
    const c = commit(sha, [cleanFile("src/ok.ts"), failingFile("src/bad.ts")], `oops ${BEGIN}`);
    const result = redactCommits([c]);
    const out = result.commits[0];
    expect(out?.message).toBe("");
    expect(out?.sha).toBe(sha);
    expect(out?.parentShas).toEqual(c.parentShas);
    expect(out?.authorName).toBe(c.authorName);
    expect(out?.authorEmail).toBe(c.authorEmail);
    expect(out?.authorDate).toBe(c.authorDate);
    expect(out?.files).toEqual([cleanFile("src/ok.ts")]);
    expect(result.exclusions).toEqual([
      { segmentKind: "commit-message", path: sha, reason: UNTERMINATED },
      { segmentKind: "file-diff", path: "src/bad.ts", reason: UNTERMINATED },
    ]);
  });

  it("keeps an empty commit message as an empty string with no record", () => {
    const result = redactCommits([commit("e".repeat(40), [cleanFile("src/a.ts")], "")]);
    expect(result.commits[0]?.message).toBe("");
    expect(result.commits[0]?.files).toHaveLength(1);
    expect(result.exclusions).toEqual([]);
  });
});

describe("redactCommits: Exclusion_Record ordering (20.7)", () => {
  it("sorts by commit input index, then path in Code_Unit_Order", () => {
    const sha1 = "9" + "f".repeat(39);
    const commits = [
      commit("0".repeat(40), [failingFile("b.ts"), failingFile("a/z.ts"), failingFile("B.ts")]),
      commit(sha1, [failingFile("zz.ts"), failingFile("A.ts")], `msg ${BEGIN}`),
    ];
    const paths = redactCommits(commits).exclusions.map((r) => [r.segmentKind, r.path]);
    expect(paths).toEqual([
      ["file-diff", "B.ts"],
      ["file-diff", "a/z.ts"],
      ["file-diff", "b.ts"],
      ["commit-message", sha1],
      ["file-diff", "A.ts"],
      ["file-diff", "zz.ts"],
    ]);
  });

  it("orders by commit index even when a later commit has smaller paths", () => {
    const commits = [
      commit("1".repeat(40), [failingFile("z.ts")]),
      commit("2".repeat(40), [failingFile("a.ts")]),
    ];
    expect(redactCommits(commits).exclusions.map((r) => r.path)).toEqual(["z.ts", "a.ts"]);
  });

  it("does not mutate its input", () => {
    const commits = [
      commit("1".repeat(40), [
        file("k.txt", [hunk([add(BEGIN), add(BODY), add(END)], `h ${SK}`)]),
        failingFile("bad.ts"),
        cleanFile("pnpm-lock.yaml"),
      ], `msg API_TOKEN=${SK}`),
    ];
    const before = structuredClone(commits);
    redactCommits(commits);
    expect(commits).toEqual(before);
  });
});

describe("redactKiroFiles (20.1, 20.5, 20.7)", () => {
  it("redacts each Kiro_File's full content with its path", () => {
    const result = redactKiroFiles([
      { path: ".kiro/steering/tech.md", content: `# Tech\n\nAPI_TOKEN=${SK}\nPORT=1\n` },
      { path: ".kiro/settings/.env.example", content: "PORT=1\n" },
      { path: ".kiro/steering/key.md", content: `a\n${BEGIN}\n${BODY}\n${END}\nb` },
    ]);
    expect(result.exclusions).toEqual([]);
    expect(result.files).toEqual([
      { path: ".kiro/steering/tech.md", content: `# Tech\n\nAPI_TOKEN=${M}\nPORT=1\n` },
      { path: ".kiro/settings/.env.example", content: `PORT=${M}\n` },
      { path: ".kiro/steering/key.md", content: `a\n${M}\nb` },
    ]);
  });

  it("drops failing files and records them by normalized path, sorted", () => {
    const files = [
      { path: ".kiro\\specs\\b\\tasks.md", content: `x ${BEGIN}` },
      { path: ".kiro/steering/ok.md", content: "fine" },
      { path: "./.kiro/hooks/a.json", content: BEGIN },
    ];
    const before = structuredClone(files);
    const result = redactKiroFiles(files);
    expect(result.files).toEqual([{ path: ".kiro/steering/ok.md", content: "fine" }]);
    expect(result.exclusions).toEqual([
      { segmentKind: "kiro-file", path: ".kiro/hooks/a.json", reason: UNTERMINATED },
      { segmentKind: "kiro-file", path: ".kiro/specs/b/tasks.md", reason: UNTERMINATED },
    ]);
    expect(files).toEqual(before);
  });
});
