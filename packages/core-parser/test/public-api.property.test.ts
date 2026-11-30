// Property-based tests for the Public_API as a whole: every representative
// public function completes without throwing on malformed input (Property 6)
// and returns deeply equal outputs for deeply equal inputs (Property 7).
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  buildCodeWindow,
  buildReelFeed,
  commitPath,
  commitsPath,
  contentsPath,
  isNoisyPath,
  mapCommitPayload,
  mapContentsPayload,
  mapTreePayload,
  normalizePath,
  parseFrontMatter,
  parseGitLog,
  parseKiroArtifacts,
  parsePublicRepoUrl,
  parseRedactedArtifacts,
  parseReelFeedJson,
  parseUnifiedDiff,
  printFrontMatter,
  printUnifiedDiff,
  redactCommits,
  redactKiroFiles,
  redactSecrets,
  scoreHunks,
  serializeReelFeed,
  treePath,
  validateReelFeed,
} from "../src/index.ts";
import type {
  BuildFeedOptions,
  FileDiff,
  FileMap,
  FileStatus,
  FrontMatter,
  Hunk,
  HunkLine,
  KiroFile,
  ParsedCommit,
  ScoreInput,
} from "../src/index.ts";

const RUNS = { numRuns: 100 };

/**
 * Calls `fn` twice, each time on a fresh structured clone of `input`, and
 * asserts both calls complete and return deeply equal outputs. Outputs are
 * structured-cloned before comparison so null-prototype records (e.g. parsed
 * front matter) compare by structure, not by prototype.
 */
function expectDeterministic<T>(input: T, fn: (value: T) => unknown): unknown {
  const first = fn(structuredClone(input));
  const second = fn(structuredClone(input));
  expect(structuredClone(second)).toStrictEqual(structuredClone(first));
  return first;
}

// ---------------------------------------------------------------------------
// String generators
// ---------------------------------------------------------------------------

/** ASCII-ish strings plus full code-point strings (incl. lone surrogates). */
const anyString = fc.oneof(fc.string(), fc.string({ unit: "binary" }));

/** Lines that look like `git log -p` / unified diff output, some malformed. */
const diffFragment = fc.constantFrom(
  "diff --git a/src/a.ts b/src/a.ts",
  "diff --git \"a/sp ace\\t.ts\" \"b/sp ace\\t.ts\"",
  "diff --git \"a/\\377\\x\" b/q",
  "diff --git a/only-one-path",
  "--- a/src/a.ts",
  "+++ b/src/a.ts",
  "--- /dev/null",
  "+++ /dev/null",
  "--- \"a/\\303\\251.ts\"",
  "@@ -1,3 +1,4 @@ function parse()",
  "@@ -0,0 +1 @@",
  "@@ -1 +1 @@",
  "@@ -x,y +z @@",
  "@@ -1,99999999999999999999 +1,2 @@",
  "@@@ -1,1 -1,1 +1,1 @@@",
  " context line",
  "+added line",
  "-deleted line",
  "\\ No newline at end of file",
  "new file mode 100644",
  "deleted file mode 100644",
  "old mode 100644",
  "new mode 100755",
  "rename from old.ts",
  "rename to new.ts",
  "similarity index 90%",
  "index abc123..def456 100644",
  "Binary files a/x.png and b/x.png differ",
  "GIT binary patch",
  "literal 0",
  "commit 0123456789abcdef0123456789abcdef01234567",
  "commit 0123456789abcdef0123456789abcdef01234567 (HEAD -> main)",
  "commit not-a-sha",
  "Merge: 0123456 89abcde",
  "Author: Ada <ada@example.com>",
  "Author: no-email",
  "Date:   Mon Jan 1 00:00:00 2024 +0000",
  "    fix: message body line",
  "API_KEY=supersecretvalue123",
  "-----BEGIN RSA PRIVATE KEY-----",
  "-----END RSA PRIVATE KEY-----",
  "Authorization: Bearer abc.def.ghi",
  "postgres://user:hunter2@db.example.com/app",
  "ghp_0123456789abcdefghijklmnopqrstuvwxyzAB",
  "",
);

/** Multi-line text mixing diff-like fragments and arbitrary strings. */
const diffLikeText = fc
  .tuple(
    fc.array(fc.oneof(diffFragment, diffFragment, anyString), { maxLength: 30 }),
    fc.constantFrom("\n", "\r\n", "\r"),
    fc.boolean(),
  )
  .map(([lines, sep, trailing]) => lines.join(sep) + (trailing ? sep : ""));

const textArb = fc.oneof(anyString, diffLikeText);

/** Front-matter-ish Markdown, often well-formed, sometimes broken. */
const frontMatterLine = fc.constantFrom(
  "---",
  "inclusion: always",
  "inclusion: fileMatch",
  "fileMatchPattern: \"*.ts\"",
  "tags: [a, \"b\", 'c']",
  "tags: [unterminated",
  "flag: true",
  "flag: false",
  "name: 'single quoted'",
  "name: \"double \\\"escaped\\\"\"",
  "name: dup",
  "# comment",
  "  ",
  "not a key value line",
  ": empty key",
  "# Heading",
  "Body text.",
  "",
);
const markdownArb = fc.oneof(
  anyString,
  fc
    .tuple(
      fc.boolean(),
      fc.array(fc.oneof(frontMatterLine, frontMatterLine, anyString), { maxLength: 15 }),
      fc.constantFrom("\n", "\r\n"),
    )
    .map(([bom, lines, sep]) => (bom ? "\uFEFF" : "") + lines.join(sep)),
);

// ---------------------------------------------------------------------------
// Well-typed model generators (for functions whose inputs must be well-typed)
// ---------------------------------------------------------------------------

const shaArb = fc
  .array(fc.constantFrom(..."0123456789abcdef"), { minLength: 40, maxLength: 40 })
  .map((chars) => chars.join(""));

const pathArb = fc.oneof(
  fc.constantFrom(
    "src/index.ts",
    "src/index.test.ts",
    "test/parser.spec.ts",
    "README.md",
    "docs/guide.md",
    "package.json",
    "pnpm-lock.yaml",
    "dist/bundle.js",
    "app.min.js",
    ".env",
    ".env.example",
    "assets/logo.png",
    "dir with space/file name.ts",
    ".kiro/specs/alpha/tasks.md",
  ),
  anyString,
);

const lineTextArb = fc.oneof(
  fc.constantFrom(
    "const x = 1;",
    "return null;",
    "// TODO: fix this bug",
    "throw new Error(\"bad\");",
    "API_KEY=supersecretvalue123",
    "",
  ),
  anyString.filter((s) => !s.includes("\n") && !s.includes("\r")),
);

const hunkLineArb: fc.Arbitrary<HunkLine> = fc.record({
  kind: fc.constantFrom<HunkLine["kind"]>("context", "add", "delete"),
  text: lineTextArb,
});

const hunkArb: fc.Arbitrary<Hunk> = fc
  .record({
    oldStart: fc.integer({ min: 0, max: 1000 }),
    newStart: fc.integer({ min: 0, max: 1000 }),
    heading: fc.constantFrom("", "function parse()", "class Scorer {"),
    lines: fc.array(hunkLineArb, { minLength: 1, maxLength: 40 }),
  })
  .map(({ oldStart, newStart, heading, lines }) => ({
    oldStart,
    oldCount: lines.filter((l) => l.kind !== "add").length,
    newStart,
    newCount: lines.filter((l) => l.kind !== "delete").length,
    heading,
    lines,
  }));

const fileDiffArb: fc.Arbitrary<FileDiff> = fc
  .record({
    oldPath: pathArb,
    newPath: pathArb,
    status: fc.constantFrom<FileStatus>("added", "deleted", "modified", "renamed"),
    isBinary: fc.boolean(),
    patchUnavailable: fc.boolean(),
    hunks: fc.array(hunkArb, { maxLength: 3 }),
  })
  .map((f) => ({
    ...f,
    oldPath: f.status === "renamed" ? f.oldPath : f.newPath,
    hunks: f.isBinary || f.patchUnavailable ? [] : f.hunks,
  }));

const commitArb: fc.Arbitrary<ParsedCommit> = fc.record({
  sha: shaArb,
  parentShas: fc.array(shaArb, { maxLength: 2 }),
  authorName: fc.oneof(fc.constantFrom("Ada", ""), anyString),
  authorEmail: fc.constantFrom("ada@example.com", "dev@example.org"),
  authorDate: fc.constantFrom("Mon Jan 1 00:00:00 2024 +0000", "2024-06-01T12:00:00Z"),
  message: fc.oneof(
    fc.constantFrom("fix: null pointer", "refactor: split", "feat: alpha spec", ""),
    textArb,
  ),
  files: fc.array(fileDiffArb, { maxLength: 3 }),
});

const scoreInputArb: fc.Arbitrary<ScoreInput> = fc
  .tuple(fc.integer({ min: 0, max: 5 }), fc.string(), fileDiffArb, hunkArb, fc.nat({ max: 5 }))
  .map(([commitIndex, commitMessageFirstLine, fileDiff, hunk, hunkIndex]) => ({
    commitIndex,
    commitMessageFirstLine,
    fileDiff,
    hunkIndex,
    hunk,
  }));

const kiroPathArb = fc.oneof(
  fc.constantFrom(
    ".kiro/specs/alpha/requirements.md",
    ".kiro/specs/alpha/design.md",
    ".kiro/specs/alpha/tasks.md",
    ".kiro/specs/beta/tasks.md",
    ".kiro\\specs\\beta\\requirements.md",
    ".kiro/steering/tech.md",
    ".kiro/agents/reviewer.md",
    ".kiro/hooks/lint.json",
    ".kiro/hooks/lint.kiro.hook",
    ".kiro/settings/mcp.json",
    "src/not-kiro.ts",
  ),
  anyString,
);

const kiroContentArb = fc.oneof(
  fc.constantFrom(
    "# Requirements\n\n### Requirement 1: Parse\n\n**User Story:** As a dev, I want parsing.\n\n#### Acceptance Criteria\n\n1. THE parser SHALL parse.\n",
    "# Design\n\n### Property 1: Order\n\n*For any* input, output is sorted.\n\n**Validates: Requirements 1.1**\n",
    "# Tasks\n\n- [x] 1. Set up\n  - [ ]* 1.1 Write tests\n    - _Requirements: 1.1_\n- [-] 2. Ship\n",
    "---\ninclusion: always\n---\n# Tech\n\nUse TypeScript.\n",
    "---\nname: Reviewer\n---\n# Reviewer\n",
    JSON.stringify({
      version: "v1",
      hooks: [{ name: "lint", trigger: "PostFileSave", action: { type: "command", command: "x" } }],
    }),
    "{ not json",
    "-----BEGIN RSA PRIVATE KEY-----\nunterminated",
  ),
  markdownArb,
  fc.jsonValue().map((v) => JSON.stringify(v)),
);

const kiroFileArb: fc.Arbitrary<KiroFile> = fc.record({ path: kiroPathArb, content: kiroContentArb });
const fileMapArb: fc.Arbitrary<FileMap> = fc.array(kiroFileArb, { maxLength: 8 });

const frontMatterArb: fc.Arbitrary<FrontMatter> = fc.dictionary(
  fc.oneof(fc.stringMatching(/^[A-Za-z][A-Za-z0-9_-]{0,8}$/), fc.string()),
  fc.oneof(fc.string(), fc.boolean(), fc.array(fc.string(), { maxLength: 4 })),
  { maxKeys: 6 },
);

const optionsArb: fc.Arbitrary<BuildFeedOptions | undefined> = fc.oneof(
  fc.constant(undefined),
  fc.record({ maxCommitReels: fc.oneof(fc.integer({ min: -2, max: 12 }), fc.double()) }),
);

/** Runs the real redact -> parse -> build pipeline. */
function buildManifest(
  commits: ParsedCommit[],
  files: FileMap,
  source: string,
  options: BuildFeedOptions | undefined,
) {
  const redacted = redactCommits(commits);
  const artifacts = parseRedactedArtifacts(redactKiroFiles(files).files);
  return buildReelFeed(redacted.commits, artifacts, source, options);
}

const manifestArb = fc
  .tuple(fc.array(commitArb, { maxLength: 3 }), fileMapArb, fc.string(), optionsArb)
  .map(([commits, files, source, options]) => buildManifest(commits, files, source, options));

// ---------------------------------------------------------------------------
// Malformed / JSON-ish value generators
// ---------------------------------------------------------------------------

/** An arbitrary value, or a value that is sometimes `fc.anything()`. */
function orAnything<T>(arb: fc.Arbitrary<T>): fc.Arbitrary<unknown> {
  return fc.oneof(arb, arb, fc.anything());
}

const commitPayloadArb: fc.Arbitrary<unknown> = fc.record(
  {
    sha: orAnything(shaArb),
    parents: orAnything(fc.array(fc.record({ sha: orAnything(shaArb) }), { maxLength: 2 })),
    commit: orAnything(
      fc.record(
        {
          author: orAnything(
            fc.record({ name: orAnything(fc.string()), email: orAnything(fc.string()), date: orAnything(fc.string()) }),
          ),
          message: orAnything(textArb),
        },
        { requiredKeys: [] },
      ),
    ),
    files: orAnything(
      fc.array(
        orAnything(
          fc.record(
            {
              filename: orAnything(pathArb),
              status: orAnything(
                fc.constantFrom("added", "removed", "modified", "renamed", "copied", "changed", "unchanged", "weird"),
              ),
              previous_filename: orAnything(pathArb),
              patch: orAnything(diffLikeText),
            },
            { requiredKeys: [] },
          ),
        ),
        { maxLength: 4 },
      ),
    ),
  },
  { requiredKeys: [] },
);

const treePayloadArb: fc.Arbitrary<unknown> = fc.record(
  {
    sha: orAnything(shaArb),
    truncated: orAnything(fc.boolean()),
    tree: orAnything(
      fc.array(
        orAnything(
          fc.record(
            { path: orAnything(kiroPathArb), type: orAnything(fc.constantFrom("blob", "tree", "commit")) },
            { requiredKeys: [] },
          ),
        ),
        { maxLength: 6 },
      ),
    ),
  },
  { requiredKeys: [] },
);

/** Base64 of arbitrary bytes, optionally wrapped with newlines like GitHub. */
const base64Arb = fc
  .tuple(fc.uint8Array({ maxLength: 64 }), fc.boolean())
  .map(([bytes, wrap]) => {
    const b64 = Buffer.from(bytes).toString("base64");
    return wrap ? (b64.match(/.{1,16}/g) ?? []).join("\n") : b64;
  });

const contentsPayloadArb: fc.Arbitrary<unknown> = fc.record(
  {
    path: orAnything(kiroPathArb),
    encoding: orAnything(fc.constantFrom("base64", "utf-8", "none", "")),
    content: orAnything(fc.oneof(base64Arb, anyString, fc.constantFrom("@@@", "QQ", "QQ=", "====", "Zm9v\nYmFy"))),
    type: orAnything(fc.constantFrom("file", "dir")),
  },
  { requiredKeys: [] },
);

/** Values shaped (or misshaped) like a File_Map. */
const malformedFileMapArb: fc.Arbitrary<unknown> = fc.oneof(
  fc.anything(),
  fc.array(
    fc.oneof(
      kiroFileArb,
      fc.record({ path: orAnything(kiroPathArb), content: orAnything(kiroContentArb) }, { requiredKeys: [] }),
      fc.anything(),
    ),
    { maxLength: 8 },
  ),
);

/** A valid manifest, a JSON-ish value, or a manifest with one field replaced. */
const reelFeedValueArb: fc.Arbitrary<unknown> = fc.oneof(
  fc.anything(),
  fc.jsonValue(),
  manifestArb,
  fc
    .tuple(manifestArb, fc.constantFrom("schemaVersion", "mode", "generator", "source", "composition", "reels"), fc.anything())
    .map(([manifest, key, value]) => ({ ...manifest, [key]: value })),
);

const repoUrlArb: fc.Arbitrary<unknown> = fc.oneof(
  anyString,
  fc.constantFrom(
    "https://github.com/octo/repo",
    "https://github.com/octo/repo.git",
    "https://github.com/octo/repo/",
    "  https://github.com/octo/repo  ",
    "http://github.com/octo/repo",
    "https://gitlab.com/octo/repo",
    "https://github.com/octo",
    "https://github.com/octo/repo/tree/main",
    "https://github.com/-bad-/repo",
    "https://user:pw@github.com/octo/repo",
    "https://github.com:443/octo/repo",
    "https://github.com/octo/repo?x=1#y",
    "https://github.com/" + "a".repeat(3000),
  ),
  fc.string().map((s) => `https://github.com/${s}`),
  fc.anything(),
);

// ---------------------------------------------------------------------------
// Property 6 + Property 7
// ---------------------------------------------------------------------------

describe("Public_API (property)", () => {
  // Feature: core-parser-engine, Property 6: Public functions never throw on malformed input
  // Feature: core-parser-engine, Property 7: Public functions are deterministic
  // **Validates: Requirements 1.6, 1.7**
  it("redactSecrets never throws and is deterministic for any text and path", () => {
    fc.assert(
      fc.property(
        textArb,
        fc.option(fc.record({ path: fc.option(pathArb, { nil: undefined }) }, { requiredKeys: [] }), {
          nil: undefined,
        }),
        (text, options) => {
          const result = expectDeterministic({ text, options }, (v) => redactSecrets(v.text, v.options));
          expect(typeof (result as { ok: unknown }).ok).toBe("boolean");
        },
      ),
      RUNS,
    );
  });

  // Feature: core-parser-engine, Property 6: Public functions never throw on malformed input
  // Feature: core-parser-engine, Property 7: Public functions are deterministic
  // **Validates: Requirements 1.6, 1.7**
  it("parseUnifiedDiff never throws and is deterministic for any text", () => {
    fc.assert(
      fc.property(textArb, (text) => {
        const result = expectDeterministic(text, parseUnifiedDiff) as ReturnType<typeof parseUnifiedDiff>;
        expect(Array.isArray(result.files)).toBe(true);
        expect(Array.isArray(result.issues)).toBe(true);
      }),
      RUNS,
    );
  });

  // Feature: core-parser-engine, Property 6: Public functions never throw on malformed input
  // Feature: core-parser-engine, Property 7: Public functions are deterministic
  // **Validates: Requirements 1.6, 1.7**
  it("parseGitLog never throws and is deterministic for any text", () => {
    fc.assert(
      fc.property(textArb, (text) => {
        const result = expectDeterministic(text, parseGitLog) as ReturnType<typeof parseGitLog>;
        expect(Array.isArray(result.commits)).toBe(true);
        expect(Array.isArray(result.issues)).toBe(true);
      }),
      RUNS,
    );
  });

  // Feature: core-parser-engine, Property 6: Public functions never throw on malformed input
  // Feature: core-parser-engine, Property 7: Public functions are deterministic
  // **Validates: Requirements 1.6, 1.7**
  it("normalizePath and isNoisyPath never throw and are deterministic for any string", () => {
    fc.assert(
      fc.property(pathArb, (path) => {
        expect(typeof expectDeterministic(path, normalizePath)).toBe("string");
        expect(typeof expectDeterministic(path, isNoisyPath)).toBe("boolean");
      }),
      RUNS,
    );
  });

  // Feature: core-parser-engine, Property 6: Public functions never throw on malformed input
  // Feature: core-parser-engine, Property 7: Public functions are deterministic
  // **Validates: Requirements 1.6, 1.7**
  it("parseFrontMatter never throws and is deterministic for any Markdown", () => {
    fc.assert(
      fc.property(markdownArb, (markdown) => {
        const result = expectDeterministic(markdown, parseFrontMatter) as ReturnType<typeof parseFrontMatter>;
        expect(typeof result.body).toBe("string");
        expect(Array.isArray(result.issues)).toBe(true);
      }),
      RUNS,
    );
  });

  // Feature: core-parser-engine, Property 6: Public functions never throw on malformed input
  // Feature: core-parser-engine, Property 7: Public functions are deterministic
  // **Validates: Requirements 1.6, 1.7**
  it("parseKiroArtifacts never throws and is deterministic for File_Map-shaped and malformed values", () => {
    fc.assert(
      fc.property(malformedFileMapArb, (files) => {
        const result = expectDeterministic(files as FileMap, parseKiroArtifacts) as ReturnType<
          typeof parseKiroArtifacts
        >;
        expect(Array.isArray(result.issues)).toBe(true);
      }),
      RUNS,
    );
  });

  // Feature: core-parser-engine, Property 6: Public functions never throw on malformed input
  // Feature: core-parser-engine, Property 7: Public functions are deterministic
  // **Validates: Requirements 1.6, 1.7**
  it("parsePublicRepoUrl never throws and is deterministic for strings and non-strings", () => {
    fc.assert(
      fc.property(repoUrlArb, (input) => {
        const result = expectDeterministic(input as string, parsePublicRepoUrl);
        expect(typeof (result as { ok: unknown }).ok).toBe("boolean");
      }),
      RUNS,
    );
  });

  // Feature: core-parser-engine, Property 6: Public functions never throw on malformed input
  // Feature: core-parser-engine, Property 7: Public functions are deterministic
  // **Validates: Requirements 1.6, 1.7**
  it("GitHub payload mappers never throw and are deterministic for any value", () => {
    fc.assert(
      fc.property(
        fc.oneof(fc.anything(), fc.jsonValue(), commitPayloadArb),
        fc.oneof(fc.anything(), fc.jsonValue(), treePayloadArb),
        fc.oneof(fc.anything(), fc.jsonValue(), contentsPayloadArb),
        (commitPayload, treePayload, contentsPayload) => {
          const commit = expectDeterministic(commitPayload, mapCommitPayload) as { issues: unknown };
          expect(Array.isArray(commit.issues)).toBe(true);
          const tree = expectDeterministic(treePayload, mapTreePayload) as ReturnType<typeof mapTreePayload>;
          expect(Array.isArray(tree.paths)).toBe(true);
          const contents = expectDeterministic(contentsPayload, mapContentsPayload) as ReturnType<
            typeof mapContentsPayload
          >;
          expect(Array.isArray(contents.issues)).toBe(true);
        },
      ),
      RUNS,
    );
  });

  // Feature: core-parser-engine, Property 6: Public functions never throw on malformed input
  // Feature: core-parser-engine, Property 7: Public functions are deterministic
  // **Validates: Requirements 1.6, 1.7**
  it("validateReelFeed never throws and is deterministic for any value", () => {
    fc.assert(
      fc.property(reelFeedValueArb, (value) => {
        const result = expectDeterministic(value, validateReelFeed) as ReturnType<typeof validateReelFeed>;
        expect(typeof result.ok).toBe("boolean");
      }),
      RUNS,
    );
  });

  // Feature: core-parser-engine, Property 6: Public functions never throw on malformed input
  // Feature: core-parser-engine, Property 7: Public functions are deterministic
  // **Validates: Requirements 1.6, 1.7**
  it("parseReelFeedJson never throws and is deterministic for strings and JSON of anything", () => {
    const jsonText = fc.oneof(
      anyString,
      fc.anything().map((v) => JSON.stringify(v) ?? ""),
      fc.jsonValue().map((v) => JSON.stringify(v)),
      manifestArb.map((m) => serializeReelFeed(m)),
      fc
        .tuple(manifestArb, fc.nat())
        .map(([m, cut]) => {
          const text = serializeReelFeed(m);
          return text.slice(0, cut % (text.length + 1));
        }),
    );
    fc.assert(
      fc.property(fc.oneof(jsonText, jsonText, fc.anything()), (text) => {
        const result = expectDeterministic(text as string, parseReelFeedJson) as ReturnType<typeof parseReelFeedJson>;
        expect(typeof result.ok).toBe("boolean");
      }),
      RUNS,
    );
  });

  // Feature: core-parser-engine, Property 6: Public functions never throw on malformed input
  // Feature: core-parser-engine, Property 7: Public functions are deterministic
  // **Validates: Requirements 1.6, 1.7**
  it("GitHub path builders never throw and are deterministic for any arguments", () => {
    const arg = fc.oneof(anyString, anyString, fc.anything());
    fc.assert(
      fc.property(arg, arg, arg, fc.option(arg, { nil: undefined }), (owner, repo, value, ref) => {
        const o = owner as string;
        const r = repo as string;
        const v = value as string;
        const opt = ref as string | undefined;
        expect(typeof expectDeterministic(null, () => commitsPath(o, r, opt))).toBe("string");
        expect(typeof expectDeterministic(null, () => commitPath(o, r, v))).toBe("string");
        expect(typeof expectDeterministic(null, () => treePath(o, r, v))).toBe("string");
        expect(typeof expectDeterministic(null, () => contentsPath(o, r, v, opt))).toBe("string");
      }),
      RUNS,
    );
  });

  // Feature: core-parser-engine, Property 7: Public functions are deterministic
  // **Validates: Requirements 1.6**
  it("printUnifiedDiff, buildCodeWindow, and scoreHunks are deterministic for well-typed inputs", () => {
    fc.assert(
      fc.property(
        fc.array(fileDiffArb, { maxLength: 4 }),
        hunkArb,
        fc.array(scoreInputArb, { maxLength: 6 }),
        (files, hunk, inputs) => {
          expect(typeof expectDeterministic(files, printUnifiedDiff)).toBe("string");
          expectDeterministic(hunk, buildCodeWindow);
          expectDeterministic(inputs, scoreHunks);
        },
      ),
      RUNS,
    );
  });

  // Feature: core-parser-engine, Property 7: Public functions are deterministic
  // **Validates: Requirements 1.6**
  it("printFrontMatter is deterministic for well-typed front matter", () => {
    fc.assert(
      fc.property(frontMatterArb, (fm) => {
        expect(typeof expectDeterministic(fm, printFrontMatter)).toBe("string");
      }),
      RUNS,
    );
  });

  // Feature: core-parser-engine, Property 7: Public functions are deterministic
  // **Validates: Requirements 1.6**
  it("redactCommits, redactKiroFiles, buildReelFeed, and serializeReelFeed are deterministic", () => {
    fc.assert(
      fc.property(
        fc.array(commitArb, { maxLength: 3 }),
        fileMapArb,
        fc.string(),
        optionsArb,
        (commits, files, source, options) => {
          expectDeterministic(commits, redactCommits);
          expectDeterministic(files, redactKiroFiles);
          const manifest = expectDeterministic({ commits, files, source, options }, (v) =>
            buildManifest(v.commits, v.files, v.source, v.options),
          ) as ReturnType<typeof buildReelFeed>;
          expect(typeof expectDeterministic(manifest, serializeReelFeed)).toBe("string");
        },
      ),
      RUNS,
    );
  });
});
