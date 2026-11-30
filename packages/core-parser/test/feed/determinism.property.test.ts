// Property-based test: the full redact -> parse -> build -> serialize
// pipeline is deterministic for deeply equal inputs.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { parseRedactedArtifacts, redactCommits, redactKiroFiles } from "../../src/redact";
import { buildReelFeed } from "../../src/feed";
import type { BuildFeedOptions } from "../../src/feed";
import { serializeReelFeed, validateReelFeed } from "../../src/schema";
import type { FileDiff, FileStatus, Hunk, HunkLine, ParsedCommit } from "../../src/diff";
import type { FileMap, KiroFile } from "../../src/kiro";

// ---------------------------------------------------------------------------
// Commit generators
// ---------------------------------------------------------------------------

const shaArb = fc
  .array(fc.constantFrom(..."0123456789abcdef"), { minLength: 40, maxLength: 40 })
  .map((chars) => chars.join(""));

// Messages mix bugfix/refactor/feature words and spec names (for linking).
const messageArb = fc.constantFrom(
  "fix: null pointer in parser",
  "Fix crash when diff is empty\n\nLonger body text.",
  "refactor: split scorer module",
  "feat: add alpha spec support",
  "docs: update README for beta",
  "chore: bump deps",
  "style: reformat code",
  "bug fix for token=abc", // env-like text in a message
  "",
);

// Code, test, docs, config, noisy, binary-ish, and .kiro/ paths.
const pathArb = fc.constantFrom(
  "src/index.ts",
  "src/parser/hunk.ts",
  "lib/util.js",
  "app/main.py",
  "src/index.test.ts",
  "test/parser.spec.ts",
  "README.md",
  "docs/guide.md",
  "package.json",
  "tsconfig.json",
  ".github/workflows/ci.yml",
  "pnpm-lock.yaml",
  "node_modules/pkg/index.js",
  "dist/bundle.js",
  "assets/logo.png",
  ".env",
  ".kiro/specs/alpha/tasks.md",
  "Makefile",
);

const lineTextArb = fc.constantFrom(
  "const x = 1;",
  "return null;",
  "if (value === undefined) throw new Error(\"bad\");",
  "// TODO: fix this bug",
  "function parse(input) {",
  "}",
  "  ",
  "",
  "import { a } from \"./a\";",
  "export default x;",
  "API_KEY=supersecretvalue123",
  "describe(\"parser\", () => {",
  "try { run(); } catch (err) { log(err); }",
  "\tindented with tab",
  "é unicode 😀",
);

const hunkLineArb: fc.Arbitrary<HunkLine> = fc.record({
  kind: fc.constantFrom<HunkLine["kind"]>("context", "add", "delete"),
  text: lineTextArb,
});

/** A Hunk whose old/new counts match its lines. */
const hunkArb: fc.Arbitrary<Hunk> = fc
  .record({
    oldStart: fc.integer({ min: 1, max: 500 }),
    newStart: fc.integer({ min: 1, max: 500 }),
    heading: fc.constantFrom("", "function parse()", "class Scorer {"),
    lines: fc.array(hunkLineArb, { minLength: 1, maxLength: 14 }),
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
    // Binary and patch-unavailable File_Diffs carry no hunks.
    hunks: f.isBinary || f.patchUnavailable ? [] : f.hunks,
  }));

const commitArb: fc.Arbitrary<ParsedCommit> = fc.record({
  sha: shaArb,
  parentShas: fc.array(shaArb, { maxLength: 2 }),
  authorName: fc.constantFrom("Ada", "Linus", ""),
  authorEmail: fc.constantFrom("ada@example.com", "dev@example.org"),
  authorDate: fc.constantFrom("Mon Jan 1 00:00:00 2024 +0000", "2024-06-01T12:00:00Z"),
  message: messageArb,
  files: fc.array(fileDiffArb, { maxLength: 4 }),
});

// ---------------------------------------------------------------------------
// File_Map generators
// ---------------------------------------------------------------------------

const specName = fc.constantFrom("alpha", "beta", "core-parser");
const specFile: fc.Arbitrary<KiroFile> = fc.oneof(
  fc.record({
    path: specName.map((n) => `.kiro/specs/${n}/requirements.md`),
    content: fc.constantFrom(
      "# Requirements\n\n### Requirement 1: Parse\n\n**User Story:** As a dev, I want parsing.\n\n#### Acceptance Criteria\n\n1. THE parser SHALL parse.\n2. THE parser SHALL sort.\n3. THE parser SHALL dedupe.\n4. THE parser SHALL not throw.\n",
      "# Requirements\n\n### Requirement 2: Sort\n\n1. THE parser SHALL sort.\n",
      "",
    ),
  }),
  fc.record({
    path: specName.map((n) => `.kiro/specs/${n}/design.md`),
    content: fc.constantFrom(
      "# Design\n\n## Overview\n\n### Property 1: Order\n\n*For any* input, output is sorted.\n\n**Validates: Requirements 1.1**\n",
      "# Design\n",
    ),
  }),
  fc.record({
    path: specName.map((n) => `.kiro/specs/${n}/tasks.md`),
    content: fc.constantFrom(
      "# Tasks\n\n- [x] 1. Set up\n  - [ ]* 1.1 Write tests\n    - _Requirements: 1.1_\n- [ ] 2. Ship\n",
      "# Tasks\n\n- [x] 1. Done\n- [x] 2. Also done\n",
    ),
  }),
);

const steeringFile: fc.Arbitrary<KiroFile> = fc.record({
  path: fc.constantFrom(".kiro/steering/tech.md", ".kiro/steering/style.md"),
  content: fc.constantFrom(
    "---\ninclusion: always\n---\n# Tech\n\nUse TypeScript.\n",
    "---\ninclusion: fileMatch\nfileMatchPattern: \"*.ts\"\n---\n# Style\n\nKeep it short.\n",
    "---\ninclusion: manual\n---\nBody without heading. password=hunter2hunter2\n",
    "No front matter at all.\n",
  ),
});

const agentFile: fc.Arbitrary<KiroFile> = fc.record({
  path: fc.constantFrom(".kiro/agents/reviewer.md", ".kiro/agents/writer.md"),
  content: fc.constantFrom(
    "---\nname: Reviewer\n---\n# Reviewer\n\nReviews code.\n",
    "# Writer\n\nWrites docs.\n",
  ),
});

const hookFile: fc.Arbitrary<KiroFile> = fc.record({
  path: fc.constantFrom(".kiro/hooks/lint.json", ".kiro/hooks/format.json"),
  content: fc.constantFrom(
    JSON.stringify({
      version: "v1",
      hooks: [
        { name: "lint", trigger: "PostFileSave", action: { type: "command", command: "pnpm lint" } },
        { name: "nudge", trigger: "Custom", matcher: ".*\\.ts", action: { type: "agent", prompt: "Hi" } },
      ],
    }),
    JSON.stringify({ hooks: [{ name: "ok", trigger: "Stop", action: { type: "command" } }] }),
    "{ not json",
  ),
});

const fileMapArb: fc.Arbitrary<FileMap> = fc.array(
  fc.oneof(specFile, steeringFile, agentFile, hookFile),
  { maxLength: 10 },
);

const optionsArb: fc.Arbitrary<BuildFeedOptions | undefined> = fc.constantFrom(
  undefined,
  { maxCommitReels: 0 },
  { maxCommitReels: 1 },
  { maxCommitReels: 3 },
  { maxCommitReels: 10 },
  { maxCommitReels: 2.5 },
);

const sourceArb = fc.constantFrom("local repository", "github:octo/repo@main", "");

// ---------------------------------------------------------------------------
// Property 17
// ---------------------------------------------------------------------------

/** Runs the real pipeline on the given inputs. */
function runPipeline(
  commits: ParsedCommit[],
  files: FileMap,
  source: string,
  options: BuildFeedOptions | undefined,
) {
  const redacted = redactCommits(commits);
  const artifacts = parseRedactedArtifacts(redactKiroFiles(files).files);
  const manifest = buildReelFeed(redacted.commits, artifacts, source, options);
  return { manifest, text: serializeReelFeed(manifest) };
}

describe("buildReelFeed (property)", () => {
  // Feature: core-parser-engine, Property 17: Reel feed building is deterministic
  // **Validates: Requirements 1.6, 21.1**
  it("produces deeply equal manifests and byte-identical JSON for deeply equal inputs", () => {
    fc.assert(
      fc.property(
        fc.array(commitArb, { maxLength: 5 }),
        fileMapArb,
        sourceArb,
        optionsArb,
        (commits, files, source, options) => {
          const commitsSnapshot = structuredClone(commits);
          const filesSnapshot = structuredClone(files);
          const optionsSnapshot = structuredClone(options);

          const first = runPipeline(
            structuredClone(commits),
            structuredClone(files),
            source,
            structuredClone(options),
          );
          const second = runPipeline(
            structuredClone(commits),
            structuredClone(files),
            source,
            structuredClone(options),
          );

          expect(second.manifest).toStrictEqual(first.manifest);
          expect(second.text).toBe(first.text);
          expect(validateReelFeed(first.manifest)).toStrictEqual({
            ok: true,
            manifest: first.manifest,
          });
          expect(first.manifest.schemaVersion).toBe(1);
          expect(first.manifest.mode).toBe("deterministic");
          expect(first.manifest.generator).toBe("@kiro-shorts/core-parser");

          // Running directly on the originals leaves them unmodified. fast-check
          // records have a null prototype, so both sides are cloned to compare
          // structure (keys, values, undefined-vs-missing) and not prototypes.
          runPipeline(commits, files, source, options);
          expect(structuredClone(commits)).toStrictEqual(commitsSnapshot);
          expect(structuredClone(files)).toStrictEqual(filesSnapshot);
          expect(structuredClone(options)).toStrictEqual(optionsSnapshot);
        },
      ),
      { numRuns: 100 },
    );
  });
});
