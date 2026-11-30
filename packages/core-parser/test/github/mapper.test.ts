import { describe, expect, it } from "vitest";
import {
  commitPath,
  commitsPath,
  contentsPath,
  mapCommitPayload,
  mapContentsPayload,
  mapTreePayload,
  treePath,
} from "../../src/github";
import type { CommitMapResult } from "../../src/github";
import { encodeBase64, encodeUtf8 } from "../../src/util";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** Base64 of the UTF-8 bytes of `text`, wrapped at 60 columns like GitHub. */
function githubBase64(text: string): string {
  const flat = encodeBase64(encodeUtf8(text));
  const lines: string[] = [];
  for (let i = 0; i < flat.length; i += 60) lines.push(flat.slice(i, i + 60));
  return lines.join("\n") + "\n";
}

/** A minimal valid single-commit payload; `overrides` replace top-level fields. */
function commitPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sha: "abc123",
    parents: [{ sha: "p1" }, { sha: "p2" }],
    commit: {
      author: { name: "Ada", email: "ada@example.com", date: "2024-01-02T03:04:05Z" },
      message: "Add feature\n\nBody text",
    },
    files: [],
    ...overrides,
  };
}

/** Asserts a successful mapping and returns it. */
function expectCommit(payload: unknown): CommitMapResult {
  const result = mapCommitPayload(payload);
  if (!("commit" in result)) {
    throw new Error(`expected a commit, got issues ${JSON.stringify(result.issues)}`);
  }
  return result;
}

/** Pointers of `invalid-github-payload` issues, in order. */
function pointers(issues: readonly { code: string; path?: string }[]): (string | undefined)[] {
  return issues.filter((i) => i.code === "invalid-github-payload").map((i) => i.path);
}

/** Hostile non-object / odd values fed to every mapper. */
function hostileValues(): unknown[] {
  const throwing: Record<string, unknown> = {};
  for (const key of ["sha", "parents", "commit", "files", "tree", "truncated", "path", "encoding", "content"]) {
    Object.defineProperty(throwing, key, {
      enumerable: true,
      get() {
        throw new Error(`getter ${key} must not run`);
      },
    });
  }
  const inherited = Object.create({
    sha: "abc",
    parents: [],
    commit: { author: { name: "a", email: "b", date: "c" }, message: "m" },
    files: [],
    tree: [{ path: ".kiro/steering/a.md", type: "blob" }],
    path: ".kiro/steering/a.md",
    encoding: "base64",
    content: githubBase64("x"),
  }) as Record<string, unknown>;
  const protoKey = JSON.parse('{"__proto__": {"sha": "polluted"}, "constructor": 1}') as unknown;
  return [
    null,
    undefined,
    0,
    42,
    Number.NaN,
    "string",
    true,
    [],
    [1, 2, 3],
    () => 1,
    Symbol("s"),
    10n,
    throwing,
    inherited,
    protoKey,
    Object.create(null),
  ];
}

// ---------------------------------------------------------------------------
// Request path builders (Requirement 19.1)
// ---------------------------------------------------------------------------

describe("GitHub request paths (Requirement 19.1)", () => {
  it("builds the four request paths", () => {
    expect(commitsPath("octo", "hello")).toBe("/repos/octo/hello/commits");
    expect(commitsPath("octo", "hello", "main")).toBe("/repos/octo/hello/commits?sha=main");
    expect(commitPath("octo", "hello", "abc123")).toBe("/repos/octo/hello/commits/abc123");
    expect(treePath("octo", "hello", "main")).toBe("/repos/octo/hello/git/trees/main?recursive=1");
    expect(contentsPath("octo", "hello", ".kiro/steering/a.md")).toBe(
      "/repos/octo/hello/contents/.kiro/steering/a.md",
    );
    expect(contentsPath("octo", "hello", ".kiro/steering/a.md", "v1")).toBe(
      "/repos/octo/hello/contents/.kiro/steering/a.md?ref=v1",
    );
  });

  it("omits an empty optional ref", () => {
    expect(commitsPath("o", "r", "")).toBe("/repos/o/r/commits");
    expect(contentsPath("o", "r", "a.md", "")).toBe("/repos/o/r/contents/a.md");
  });

  it("percent-encodes owner, repo, and ref so they cannot change the route", () => {
    expect(commitPath("a/b", "c?d", "feature/x y#z")).toBe(
      "/repos/a%2Fb/c%3Fd/commits/feature%2Fx%20y%23z",
    );
    expect(commitsPath("o", "r", "50%&x=1")).toBe("/repos/o/r/commits?sha=50%25%26x%3D1");
    expect(treePath("o", "r", "refs/heads/main")).toBe(
      "/repos/o/r/git/trees/refs%2Fheads%2Fmain?recursive=1",
    );
  });

  it("leaves unreserved characters as-is and encodes UTF-8 with uppercase hex", () => {
    expect(commitPath("A-z.0_9~", "r", "é")).toBe("/repos/A-z.0_9~/r/commits/%C3%A9");
    expect(commitPath("o", "r", "😀")).toBe("/repos/o/r/commits/%F0%9F%98%80");
  });

  it("encodes lone surrogates as U+FFFD without throwing", () => {
    expect(commitPath("o", "r", "\uD800")).toBe("/repos/o/r/commits/%EF%BF%BD");
    expect(commitPath("\uDC00x", "r", "main")).toBe("/repos/%EF%BF%BDx/r/commits/main");
  });

  it("normalizes the file path and encodes each segment, keeping separators", () => {
    expect(contentsPath("o", "r", "./.kiro\\steering//my file?.md", "a/b")).toBe(
      "/repos/o/r/contents/.kiro/steering/my%20file%3F.md?ref=a%2Fb",
    );
    expect(contentsPath("o", "r", "/dir/")).toBe("/repos/o/r/contents/dir");
  });

  it("treats non-string arguments as empty strings", () => {
    const bad = (v: unknown): string => v as string;
    expect(commitPath(bad(null), bad(42), bad({}))).toBe("/repos///commits/");
    expect(commitsPath("o", "r", bad(7))).toBe("/repos/o/r/commits");
    expect(contentsPath("o", "r", bad(["a"]), bad(undefined))).toBe("/repos/o/r/contents/");
    expect(() => treePath(bad(Symbol("s")), bad(10n), bad(() => 1))).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Single-commit payloads (Requirements 19.2–19.4, 19.8)
// ---------------------------------------------------------------------------

describe("mapCommitPayload: commit fields (Requirement 19.2)", () => {
  it("maps commit metadata with the raw date and parents in order", () => {
    const { commit, issues } = expectCommit(
      commitPayload({
        commit: {
          author: { name: "Ada", email: "ada@example.com", date: "  not-a-date  " },
          message: "msg",
        },
      }),
    );
    expect(issues).toEqual([]);
    expect(commit).toEqual({
      sha: "abc123",
      parentShas: ["p1", "p2"],
      authorName: "Ada",
      authorEmail: "ada@example.com",
      authorDate: "  not-a-date  ",
      message: "msg",
      files: [],
    });
  });

  it("returns one File_Diff per files entry in payload order with parsed hunks", () => {
    const patch = [
      "@@ -1,2 +1,2 @@ heading",
      " keep",
      "-old",
      "+new",
      "@@ -10 +10,2 @@",
      " ctx",
      "+tail",
      "\\ No newline at end of file",
    ].join("\n");
    const { commit, issues } = expectCommit(
      commitPayload({
        files: [
          { filename: "src/b.ts", status: "modified", patch },
          { filename: "src/a.ts", status: "added", patch: "@@ -0,0 +1 @@\n+hi" },
        ],
      }),
    );
    expect(issues).toEqual([]);
    expect(commit.files.map((f) => f.newPath)).toEqual(["src/b.ts", "src/a.ts"]);
    expect(commit.files[0]).toEqual({
      oldPath: "src/b.ts",
      newPath: "src/b.ts",
      status: "modified",
      isBinary: false,
      patchUnavailable: false,
      hunks: [
        {
          oldStart: 1,
          oldCount: 2,
          newStart: 1,
          newCount: 2,
          heading: "heading",
          lines: [
            { kind: "context", text: "keep" },
            { kind: "delete", text: "old" },
            { kind: "add", text: "new" },
          ],
        },
        {
          oldStart: 10,
          oldCount: 1,
          newStart: 10,
          newCount: 2,
          heading: "",
          lines: [
            { kind: "context", text: "ctx" },
            { kind: "add", text: "tail", noNewlineAtEof: true },
          ],
        },
      ],
    });
  });
});

describe("mapCommitPayload: status table and paths (Requirement 19.3)", () => {
  it.each([
    ["added", "added"],
    ["removed", "deleted"],
    ["modified", "modified"],
    ["changed", "modified"],
    ["copied", "added"],
  ] as const)("maps %s to %s with the same path on both sides", (github, expected) => {
    const { commit, issues } = expectCommit(
      commitPayload({ files: [{ filename: "dir\\x.md", status: github, patch: "" }] }),
    );
    expect(issues).toEqual([]);
    expect(commit.files).toHaveLength(1);
    expect(commit.files[0]?.status).toBe(expected);
    expect(commit.files[0]?.oldPath).toBe("dir/x.md");
    expect(commit.files[0]?.newPath).toBe("dir/x.md");
    expect(commit.files[0]?.hunks).toEqual([]);
    expect(commit.files[0]?.patchUnavailable).toBe(false);
  });

  it("maps renamed with previous_filename as oldPath", () => {
    const { commit } = expectCommit(
      commitPayload({
        files: [{ filename: "new/name.ts", status: "renamed", previous_filename: "./old//name.ts" }],
      }),
    );
    expect(commit.files[0]).toMatchObject({
      oldPath: "old/name.ts",
      newPath: "new/name.ts",
      status: "renamed",
    });
  });

  it("skips unknown statuses (including unchanged) and renamed without previous_filename", () => {
    const result = expectCommit(
      commitPayload({
        files: [
          { filename: "a", status: "unchanged" },
          { filename: "b", status: "exploded" },
          { filename: "c", status: "renamed" },
          { filename: "d", status: "renamed", previous_filename: 5 },
          { filename: "e", status: "modified" },
        ],
      }),
    );
    expect(result.commit.files.map((f) => f.newPath)).toEqual(["e"]);
    expect(pointers(result.issues)).toEqual([
      "/files/0/status",
      "/files/1/status",
      "/files/2/previous_filename",
      "/files/3/previous_filename",
    ]);
  });

  it("skips malformed files entries with one issue each and keeps the rest", () => {
    const accessor: unknown[] = [];
    Object.defineProperty(accessor, "0", {
      enumerable: true,
      get() {
        throw new Error("must not run");
      },
    });
    const result = expectCommit(
      commitPayload({
        files: [
          null,
          "x",
          [],
          { status: "added" },
          { filename: 3, status: "added" },
          { filename: "f" },
          {},
          { filename: "ok.ts", status: "added" },
        ],
      }),
    );
    expect(result.commit.files.map((f) => f.newPath)).toEqual(["ok.ts"]);
    expect(pointers(result.issues)).toEqual([
      "/files/0",
      "/files/1",
      "/files/2",
      "/files/3/filename",
      "/files/4/filename",
      "/files/5/status",
      "/files/6/filename",
      "/files/6/status",
    ]);

    const fromAccessor = expectCommit(commitPayload({ files: accessor }));
    expect(fromAccessor.commit.files).toEqual([]);
    expect(pointers(fromAccessor.issues)).toEqual(["/files/0"]);
  });
});

describe("mapCommitPayload: missing or malformed patch (Requirements 19.3, 19.4)", () => {
  it("returns zero hunks and patchUnavailable when patch is absent or not a string", () => {
    const { commit, issues } = expectCommit(
      commitPayload({
        files: [
          { filename: "img.png", status: "added" },
          { filename: "big.bin", status: "modified", patch: null },
          { filename: "n.txt", status: "removed", patch: 12 },
        ],
      }),
    );
    expect(issues).toEqual([]);
    for (const file of commit.files) {
      expect(file.hunks).toEqual([]);
      expect(file.patchUnavailable).toBe(true);
      expect(file.isBinary).toBe(false);
    }
    expect(commit.files.map((f) => f.status)).toEqual(["added", "modified", "deleted"]);
  });

  it("drops a File_Diff with a malformed hunk and reports the line within the patch", () => {
    const patch = "@@ -1 +1 @@\n-a\n+b\n@@ -5,2 +5,2 @@\n x";
    const result = expectCommit(
      commitPayload({
        files: [
          { filename: "bad.ts", status: "modified", patch },
          { filename: "good.ts", status: "modified", patch: "@@ -1 +1 @@\n-a\n+b" },
          { filename: "hdr.ts", status: "modified", patch: "@@ -x +1 @@\n+b" },
        ],
      }),
    );
    expect(result.commit.files.map((f) => f.newPath)).toEqual(["good.ts"]);
    expect(result.issues.map((i) => [i.code, i.path, i.line])).toEqual([
      ["malformed-hunk", "bad.ts", 4],
      ["malformed-hunk", "hdr.ts", 1],
    ]);
  });

  it("parses CRLF patches like LF patches", () => {
    const { commit } = expectCommit(
      commitPayload({ files: [{ filename: "a", status: "modified", patch: "@@ -1 +1 @@\r\n-a\r\n+b\r\n" }] }),
    );
    expect(commit.files[0]?.hunks[0]?.lines).toEqual([
      { kind: "delete", text: "a" },
      { kind: "add", text: "b" },
    ]);
  });
});

describe("mapCommitPayload: invalid payloads (Requirement 19.8)", () => {
  it("returns a root issue for non-object payloads", () => {
    for (const value of [null, undefined, 1, "s", true, [], [commitPayload()]]) {
      const result = mapCommitPayload(value);
      expect("commit" in result).toBe(false);
      expect(result.issues).toEqual([
        expect.objectContaining({ code: "invalid-github-payload", path: "" }),
      ]);
    }
  });

  it.each([
    ["sha", { sha: 1 }, ["/sha"]],
    ["parents", { parents: "p" }, ["/parents"]],
    ["parent sha", { parents: [{ sha: "a" }, {}, null] }, ["/parents/1/sha", "/parents/2/sha"]],
    ["commit", { commit: null }, ["/commit"]],
    ["files", { files: {} }, ["/files"]],
  ] as const)("reports missing %s with its JSON Pointer", (_label, overrides, expected) => {
    const result = mapCommitPayload(commitPayload(overrides));
    expect("commit" in result).toBe(false);
    expect(pointers(result.issues)).toEqual(expected);
    expect(result.issues.every((i) => i.message.length > 0)).toBe(true);
  });

  it("reports every bad author and message field", () => {
    const result = mapCommitPayload(
      commitPayload({ sha: undefined, commit: { author: { name: "a" }, message: 3 }, files: undefined }),
    );
    expect("commit" in result).toBe(false);
    expect(pointers(result.issues)).toEqual([
      "/sha",
      "/commit/author/email",
      "/commit/author/date",
      "/commit/message",
      "/files",
    ]);
    const noAuthor = mapCommitPayload(commitPayload({ commit: { message: "m" } }));
    expect(pointers(noAuthor.issues)).toEqual(["/commit/author"]);
  });

  it("ignores inherited fields and never invokes getters", () => {
    for (const value of hostileValues()) {
      expect(() => mapCommitPayload(value)).not.toThrow();
      const result = mapCommitPayload(value);
      expect("commit" in result).toBe(false);
      expect(result.issues.length).toBeGreaterThan(0);
    }
  });
});

// ---------------------------------------------------------------------------
// Recursive tree payloads (Requirements 19.5, 19.8)
// ---------------------------------------------------------------------------

describe("mapTreePayload (Requirement 19.5)", () => {
  it("returns Kiro_File blob paths, normalized and sorted in Code_Unit_Order", () => {
    const result = mapTreePayload({
      sha: "t",
      truncated: false,
      tree: [
        { path: ".kiro/steering/zeta.md", type: "blob" },
        { path: ".kiro/specs/feat/tasks.md", type: "blob" },
        { path: ".kiro/hooks/lint.json", type: "blob" },
        { path: ".kiro/agents/Bot.md", type: "blob" },
        { path: ".kiro\\steering\\Alpha.md", type: "blob" },
        { path: ".kiro/specs/feat/requirements.md", type: "blob" },
        { path: ".kiro/specs/feat", type: "tree" },
        { path: ".kiro/steering/dir.md", type: "tree" },
        { path: ".kiro/steering/sub/nested.md", type: "blob" },
        { path: ".kiro/specs/feat/notes.md", type: "blob" },
        { path: ".kiro/hooks/lint.md", type: "blob" },
        { path: "README.md", type: "blob" },
        { path: "src/.kiro/steering/x.md", type: "blob" },
        { path: ".kiro/steering/sub", type: "commit" },
      ],
    });
    expect(result.issues).toEqual([]);
    expect(result.paths).toEqual([
      ".kiro/agents/Bot.md",
      ".kiro/hooks/lint.json",
      ".kiro/specs/feat/requirements.md",
      ".kiro/specs/feat/tasks.md",
      ".kiro/steering/Alpha.md",
      ".kiro/steering/zeta.md",
    ]);
  });

  it("reports tree-truncated while still returning the paths seen", () => {
    const result = mapTreePayload({
      truncated: true,
      tree: [{ path: ".kiro/steering/a.md", type: "blob" }],
    });
    expect(result.paths).toEqual([".kiro/steering/a.md"]);
    expect(result.issues.map((i) => i.code)).toEqual(["tree-truncated"]);
  });

  it("only treats boolean true as truncated", () => {
    for (const truncated of ["true", 1, null]) {
      expect(mapTreePayload({ truncated, tree: [] }).issues).toEqual([]);
    }
  });

  it("skips malformed entries with one issue per bad field", () => {
    const result = mapTreePayload({
      tree: [
        null,
        5,
        { type: "blob" },
        { path: ".kiro/steering/b.md" },
        { path: 1, type: 2 },
        { path: ".kiro/steering/ok.md", type: "blob" },
      ],
    });
    expect(result.paths).toEqual([".kiro/steering/ok.md"]);
    expect(pointers(result.issues)).toEqual([
      "/tree/0",
      "/tree/1",
      "/tree/2/path",
      "/tree/3/type",
      "/tree/4/path",
      "/tree/4/type",
    ]);
  });

  it("reports a missing tree and non-object payloads without throwing", () => {
    expect(mapTreePayload({ truncated: true })).toEqual({
      paths: [],
      issues: [
        expect.objectContaining({ code: "invalid-github-payload", path: "/tree" }),
        expect.objectContaining({ code: "tree-truncated" }),
      ],
    });
    for (const value of hostileValues()) {
      expect(() => mapTreePayload(value)).not.toThrow();
      const result = mapTreePayload(value);
      expect(result.paths).toEqual([]);
      expect(result.issues.length).toBeGreaterThan(0);
    }
    expect(pointers(mapTreePayload(null).issues)).toEqual([""]);
  });
});

// ---------------------------------------------------------------------------
// Contents payloads (Requirements 19.6–19.8)
// ---------------------------------------------------------------------------

describe("mapContentsPayload (Requirements 19.6, 19.7)", () => {
  it("decodes line-wrapped base64 UTF-8 content into a Kiro_File", () => {
    const text = "---\ninclusion: always\n---\n# Steering ✓ é 😀\n" + "long line ".repeat(20);
    const result = mapContentsPayload({
      type: "file",
      path: ".kiro/steering/a.md",
      encoding: "base64",
      content: githubBase64(text),
    });
    expect(githubBase64(text).split("\n").length).toBeGreaterThan(2);
    expect(result).toEqual({
      file: { path: ".kiro/steering/a.md", content: text },
      exclusions: [],
      issues: [],
    });
  });

  it("normalizes the path and returns decoded text without CRLF conversion", () => {
    const result = mapContentsPayload({
      path: "./.kiro\\hooks//h.json",
      encoding: "base64",
      content: githubBase64("{\r\n}\r\n"),
    });
    expect(result.file).toEqual({ path: ".kiro/hooks/h.json", content: "{\r\n}\r\n" });
  });

  it("decodes empty content to an empty file", () => {
    expect(mapContentsPayload({ path: "a.md", encoding: "base64", content: "" }).file).toEqual({
      path: "a.md",
      content: "",
    });
  });

  it.each([
    ["a non-base64 encoding", { encoding: "none", content: "" }],
    ["a non-base64 encoding with no content", { encoding: "utf-8" }],
    ["invalid base64 characters", { encoding: "base64", content: "!!!!" }],
    ["a bad base64 length", { encoding: "base64", content: "abc" }],
    ["interior padding", { encoding: "base64", content: "ab==cd==" }],
    ["invalid UTF-8", { encoding: "base64", content: encodeBase64([0xff, 0xfe]) }],
    ["a truncated UTF-8 sequence", { encoding: "base64", content: encodeBase64([0xe2, 0x82]) }],
  ] as const)("excludes the file for %s", (_label, fields) => {
    const result = mapContentsPayload({ path: ".kiro/steering/x.md", ...fields });
    expect(result).toEqual({
      exclusions: [{ segmentKind: "kiro-file", path: ".kiro/steering/x.md", reason: "invalid-encoding" }],
      issues: [],
    });
  });

  it("reports missing required fields with JSON Pointers (Requirement 19.8)", () => {
    expect(pointers(mapContentsPayload({ encoding: "base64", content: "" }).issues)).toEqual(["/path"]);
    expect(pointers(mapContentsPayload({ path: "a.md", content: "" }).issues)).toEqual(["/encoding"]);
    expect(pointers(mapContentsPayload({}).issues)).toEqual(["/path", "/encoding"]);
    const noContent = mapContentsPayload({ path: "a.md", encoding: "base64", content: null });
    expect(noContent).toEqual({
      exclusions: [],
      issues: [expect.objectContaining({ code: "invalid-github-payload", path: "/content" })],
    });
  });

  it("never throws on hostile payloads", () => {
    for (const value of hostileValues()) {
      expect(() => mapContentsPayload(value)).not.toThrow();
      const result = mapContentsPayload(value);
      expect(result.file).toBeUndefined();
      expect(result.exclusions).toEqual([]);
      expect(result.issues.length).toBeGreaterThan(0);
    }
    expect(pointers(mapContentsPayload([]).issues)).toEqual([""]);
  });
});
