# Design Document

## Overview

This design implements the parsing engine of `@kiro-shorts/core-parser`: a pure, zero-runtime-dependency TypeScript package that turns raw repository input (unified git diffs, `git log -p` patches, `.kiro/` artifacts, GitHub REST payloads, and pasted repo URLs) into typed, redacted data, and then into a deterministic `ReelFeedManifest`.

The engine is a pipeline of pure stages. Each stage is a pure function: identical inputs produce deeply equal outputs, with no I/O, no clock, no randomness, and no network. The design honors the requirements' recorded decisions D1–D7 and the package boundary rules from the steering files: no browser or UI framework code, no `node:` imports in `src/`, and every Source_File at 250 lines or fewer.

The pipeline, left to right:

```text
raw input ──▶ parse ──▶ redact ──▶ filter + window + score ──▶ build feed ──▶ serialize / validate
             (diff,     (secret    (noise filter, code         (ReelFeed     (canonical JSON,
              kiro,      redactor,   windows, hunk scoring)      Builder)      schema validator)
              github,    pipeline
              url)       + brands)
```

Two cross-cutting rules shape every stage:

- **Redaction is upstream of the feed.** Redaction runs before any content reaches window building, scoring, or the Reel_Feed_Builder. The builder accepts only values branded `Redacted<T>`, a brand that only the Redaction_Pipeline can mint (D7, Requirement 20.8).
- **No throwing on malformed input.** Public functions return Result-style values (`{ ok, ... }`) or collect structured `Parse_Issue` / `Validation_Error` records, and always complete (Requirement 1.7).

### Research notes

Three facts from the locked stack and requirements shape the design and were confirmed against the repository:

- **Zero runtime dependencies (D6).** The package has no `dependencies` today and must keep it that way. Front-matter parsing (a YAML subset), JSON schema validation, base64 decoding, and UTF-8 decoding are all hand-written. No `node:` module (`Buffer`, `atob`) is available in `src/` per Requirement 1.4, so base64 and UTF-8 decoders are written from first principles over `string`/`number[]`.
- **Determinism forbids a class of globals (Requirement 1.4).** `new Date`, `Date.now`, `Math.random`, `crypto`, `Intl`, `localeCompare`, timers, and browser globals are banned in `src/`. All string ordering uses Code_Unit_Order (plain `<` on strings), captured in one `compareCodeUnits` helper so no call site reaches for `localeCompare`.
- **Tests run under Vitest + fast-check only.** The package already pins `vitest@4.1.12` and `fast-check@4.11.0` as devDependencies and uses the `../src/index.ts` import style with `vitest run`. The design adds no new devDependencies; property tests use fast-check with `numRuns: 100`.

## Architecture

### Module layout under `packages/core-parser/src/`

Code is split into focused folders, each file one responsibility and `<= 250` lines. A folder's `index.ts` re-exports its public surface; the package entry `src/index.ts` re-exports the Public_API. Line budgets are estimates that leave headroom under the 250-line cap; when a file approaches the cap it splits further.

```text
src/
├── index.ts                      Public_API re-exports + clampFrame, CORE_PARSER_NAME   (~60)
├── util/
│   ├── index.ts                  re-exports                                             (~10)
│   ├── sort.ts                   compareCodeUnits, sortByCodeUnits                       (~40)
│   ├── base64.ts                 decodeBase64 (hand-written, line-break tolerant)        (~90)
│   ├── utf8.ts                   decodeUtf8 (byte[] → string, invalid → error)           (~110)
│   └── result.ts                 Result / Ok / Err helpers, ParseIssue/ExclusionRecord   (~70)
├── paths/
│   ├── index.ts                  re-exports                                             (~10)
│   └── normalize.ts              normalizePath, basename, isEnvFile                      (~70)
├── redact/
│   ├── index.ts                  re-exports                                             (~10)
│   ├── patterns.ts               shared regex sources + Redaction_Mask constant          (~90)
│   ├── env.ts                    Env_Assignment redaction                                (~120)
│   ├── connection.ts             connection-string password redaction                    (~70)
│   ├── bearer.ts                 Bearer_Credential + Authorization line redaction         (~90)
│   ├── token.ts                  Token_Pattern redaction                                 (~90)
│   ├── pem.ts                    PEM_Block detection + fail-closed                        (~110)
│   └── redact-secrets.ts         redactSecrets orchestration (rule order)                (~130)
├── diff/
│   ├── index.ts                  re-exports                                             (~10)
│   ├── unquote-path.ts           C-style quoted path decoding                            (~90)
│   ├── hunk.ts                   hunk body parse + header parse + validation             (~180)
│   ├── parse-unified-diff.ts     parseUnifiedDiff state machine                          (~200)
│   ├── parse-git-log.ts          parseGitLog (commit splitting + message)                (~170)
│   ├── print-unified-diff.ts     printUnifiedDiff                                        (~120)
│   ├── noise.ts                  isNoisyPath                                             (~80)
│   ├── window.ts                 buildCodeWindow (selection rule)                        (~190)
│   └── score.ts                  scoreHunks (categories, weights, ranking)               (~210)
├── kiro/
│   ├── index.ts                  re-exports                                             (~10)
│   ├── front-matter.ts           parseFrontMatter / printFrontMatter (YAML subset)       (~210)
│   ├── markdown.ts               heading/paragraph/summary helpers                       (~120)
│   ├── spec.ts                   requirements/design/tasks parsing                       (~230)
│   ├── steering-agent.ts         steering + agent record parsing                         (~180)
│   ├── hooks.ts                  hook file parsing                                       (~150)
│   └── parse-artifacts.ts        parseKiroArtifacts (grouping, dedupe, ordering)         (~180)
├── github/
│   ├── index.ts                  re-exports                                             (~10)
│   ├── repo-url.ts               parsePublicRepoUrl (validation order)                   (~220)
│   ├── paths.ts                  request path builders (percent-encoded)                 (~90)
│   └── mapper.ts                 commit/tree/contents payload mapping                    (~230)
├── redact/pipeline.ts            redactCommits, redactKiroFiles, brand minting           (~230)
├── feed/
│   ├── index.ts                  re-exports                                             (~10)
│   ├── reel-ids.ts               deterministic id derivation                            (~70)
│   ├── scenes.ts                 per-kind scene builders + durations                     (~230)
│   ├── build-feed.ts             buildReelFeed orchestration + ordering                  (~220)
│   └── language-table.ts         extension → language map                               (~60)
└── schema/
    ├── index.ts                  re-exports                                             (~10)
    ├── types.ts                  ReelFeedManifest + payload types                       (~180)
    ├── serialize.ts              serializeReelFeed (canonical JSON)                      (~140)
    └── validate.ts               validateReelFeed / parseReelFeedJson                    (~240)
```

The branded-types module `redact/pipeline.ts` is listed at the `redact/` level (not nested) because it depends on both `redact/` and `diff/` and `kiro/`; it is the only place `Redacted<T>` brands are minted.

### Module dependency graph

Dependencies point downward only; there are no cycles. Redaction (`redact/`) is strictly upstream of the feed (`feed/`). The feed consumes only branded redacted values produced by `redact/pipeline.ts`.

```mermaid
graph TD
  index[src/index.ts]
  util[util/]
  paths[paths/]
  redact[redact/ core rules]
  diff[diff/]
  kiro[kiro/]
  github[github/]
  pipeline[redact/pipeline.ts]
  feed[feed/]
  schema[schema/]

  paths --> util
  redact --> util
  diff --> util
  diff --> paths
  kiro --> util
  kiro --> paths
  kiro --> redact
  github --> util
  github --> paths
  github --> diff
  pipeline --> redact
  pipeline --> diff
  pipeline --> kiro
  feed --> pipeline
  feed --> diff
  feed --> kiro
  feed --> schema
  schema --> util
  schema --> redact
  index --> paths
  index --> redact
  index --> diff
  index --> kiro
  index --> github
  index --> pipeline
  index --> feed
  index --> schema
```

Key edges:

- `schema/validate.ts` depends on `redact/` so Requirement 22.10 (`unredacted-secret`) can re-run the Secret_Redactor on every manifest string.
- `github/mapper.ts` depends on `diff/` to parse `patch` strings with the Requirement 7 rules.
- `feed/` depends on `schema/` for the manifest types it constructs and on `pipeline` for the branded inputs it accepts.

### Package boundary enforcement

The banned-API list (Requirement 1.4) and the 250-line limit are enforced by a guard test that reads every file under `src/` (Testing Strategy). No `src/` file imports `react`, `react-dom`, `vite`, or any `node:` module; `util/base64.ts` and `util/utf8.ts` exist precisely so no `node:` `Buffer` is needed.

## Components and Interfaces

All signatures are TypeScript. Result-style unions carry either success data or structured errors. The engine never throws for malformed input.

### Shared result and issue types (`util/result.ts`)

```ts
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export interface ParseIssue {
  code: string;
  message: string;
  path?: string;   // Normalized_Path when known
  line?: number;   // 1-based line in the input text
}

export interface ExclusionRecord {
  segmentKind: "file-diff" | "kiro-file" | "commit-message";
  path: string;    // Normalized_Path or commit SHA
  reason: string;
}
```

### Paths (`paths/`)

```ts
export function normalizePath(path: string): string;      // Req 2.1, 2.2
export function basename(normalized: string): string;     // last '/'-segment
export function isEnvFile(normalized: string): boolean;   // Basename ~ /^\.env(\.|$)/i
```

### Secret redaction (`redact/`)

```ts
export const REDACTION_MASK = "[REDACTED]" as const;

export interface RedactOptions { path?: string; }

export type RedactionResult =
  | { ok: true; text: string }
  | { ok: false; reason: "unterminated-pem-block" };

export function redactSecrets(text: string, options?: RedactOptions): RedactionResult; // Req 3–5
```

### Diff parsing, noise, windows, scoring (`diff/`)

```ts
export type FileStatus = "added" | "deleted" | "modified" | "renamed";
export type LineKind = "context" | "add" | "delete";

export interface HunkLine { kind: LineKind; text: string; noNewlineAtEof?: boolean; }

export interface Hunk {
  oldStart: number; oldCount: number;
  newStart: number; newCount: number;
  heading: string;              // text after the second @@, may be ""
  lines: HunkLine[];
}

export interface FileDiff {
  oldPath: string; newPath: string;
  status: FileStatus;
  isBinary: boolean;
  patchUnavailable: boolean;
  hunks: Hunk[];
}

export interface ParsedCommit {
  sha: string; parentShas: string[];
  authorName: string; authorEmail: string;
  authorDate: string;           // raw string, no parsing (Req 8.6)
  message: string;
  files: FileDiff[];
}

export interface DiffParseResult { files: FileDiff[]; issues: ParseIssue[]; }       // Req 7
export interface GitLogParseResult { commits: ParsedCommit[]; issues: ParseIssue[]; } // Req 8

export function parseUnifiedDiff(text: string): DiffParseResult;
export function parseGitLog(text: string): GitLogParseResult;
export function printUnifiedDiff(files: FileDiff[]): string;   // Req 9, LF endings

export function isNoisyPath(path: string): boolean;            // Req 10

export const MIN_WINDOW_LINES = 12;
export const MAX_WINDOW_LINES = 28;

export interface CodeWindow {
  codeBefore: string[]; codeAfter: string[];
  startLineBefore: number; startLineAfter: number;
  truncated: boolean; belowMinimum: boolean;
}
export function buildCodeWindow(hunk: Hunk): CodeWindow;       // Req 11

export type HunkCategory =
  | "bugfix" | "logic" | "refactor" | "test"
  | "other" | "config" | "docs" | "style";

export interface ScoredHunk {
  commitIndex: number; fileDiff: FileDiff; hunkIndex: number; hunk: Hunk;
  category: HunkCategory; score: number;
}
export interface ScoreInput {
  commitIndex: number; commitMessageFirstLine: string;
  fileDiff: FileDiff; hunkIndex: number; hunk: Hunk;
}
export function scoreHunks(inputs: ScoreInput[]): ScoredHunk[]; // Req 12, ranked
```

### Kiro artifact parsing (`kiro/`)

```ts
export interface FrontMatterValue { } // scalar | boolean | string[]
export type FrontMatter = Record<string, string | boolean | string[]>;

export interface FrontMatterResult {
  frontMatter: FrontMatter; body: string; issues: ParseIssue[];
}
export function parseFrontMatter(markdown: string): FrontMatterResult;  // Req 13
export function printFrontMatter(fm: FrontMatter): string;              // Req 13.5

export interface KiroFile { path: string; content: string; }
export type FileMap = KiroFile[];

export interface Requirement { id: string; title: string; userStory: string; criteria: { id: string; text: string }[]; }
export interface DesignProperty { id: string; title: string; statement: string; validates: string[]; }
export interface TaskItem {
  id: string; title: string; completed: boolean; optional: boolean;
  level: 0 | 1; requirements: string[];
}
export interface SpecRecord {
  name: string;
  requirements?: { title: string; items: Requirement[] };
  design?: { title: string; sections: string[]; properties: DesignProperty[] };
  tasks?: { title: string; items: TaskItem[] };
}

export type InclusionMode = "always" | "fileMatch" | "manual" | "auto" | "unknown";
export interface SteeringRecord {
  path: string; frontMatter: FrontMatter; title: string; summary: string;
  inclusion: InclusionMode; fileMatchPattern?: string;
}
export interface AgentRecord { path: string; frontMatter: FrontMatter; name: string; title: string; summary: string; }

export type HookTrigger = string; // one of the 14 known triggers or arbitrary
export interface HookRecord {
  path: string; entryIndex: number; name: string; trigger: HookTrigger;
  matcher?: string; actionType: "command" | "agent";
  command?: string; prompt?: string; knownTrigger: boolean;
}

export interface KiroArtifactSet {
  specs: SpecRecord[]; steering: SteeringRecord[];
  agents: AgentRecord[]; hooks: HookRecord[];
  issues: ParseIssue[]; exclusions: ExclusionRecord[];
}
export function parseKiroArtifacts(files: FileMap): KiroArtifactSet;    // Req 14–17
```

### GitHub URL and payload mapping (`github/`)

```ts
export type RepoUrlResult =
  | { ok: true; owner: string; repo: string; canonicalUrl: string; extraPath: string }
  | { ok: false; error: { code:
        | "too-long" | "unsupported-scheme" | "credentials-not-allowed"
        | "unsupported-host" | "invalid-repo-path"; message: string } };
export function parsePublicRepoUrl(input: string): RepoUrlResult;       // Req 18

export function commitsPath(owner: string, repo: string, ref?: string): string;
export function commitPath(owner: string, repo: string, ref: string): string;
export function treePath(owner: string, repo: string, ref: string): string;
export function contentsPath(owner: string, repo: string, filePath: string, ref?: string): string; // Req 19.1

export interface CommitMapResult { commit: ParsedCommit; issues: ParseIssue[]; }
export function mapCommitPayload(payload: unknown): CommitMapResult | { issues: ParseIssue[] }; // Req 19.2–19.4, 19.8
export function mapTreePayload(payload: unknown): { paths: string[]; issues: ParseIssue[] };    // Req 19.5
export function mapContentsPayload(payload: unknown): { file?: KiroFile; exclusions: ExclusionRecord[]; issues: ParseIssue[] }; // Req 19.6–19.8
```

### Redaction pipeline + brands (`redact/pipeline.ts`)

```ts
declare const redactedBrand: unique symbol;
export type Redacted<T> = T & { readonly [redactedBrand]: "redacted" };

export interface RedactCommitsResult {
  commits: Redacted<ParsedCommit>[]; exclusions: ExclusionRecord[];
}
export function redactCommits(commits: ParsedCommit[]): RedactCommitsResult; // Req 20.2–20.7

export interface RedactKiroResult {
  files: Redacted<KiroFile>[]; exclusions: ExclusionRecord[];
}
export function redactKiroFiles(files: FileMap): RedactKiroResult;           // Req 20.1

// Convenience: redact a File_Map then parse it (both branded).
export function parseRedactedArtifacts(files: Redacted<KiroFile>[]): Redacted<KiroArtifactSet>;
```

### Feed building, serialization, validation (`feed/`, `schema/`)

```ts
export interface BuildFeedOptions { maxCommitReels?: number; } // default 10 (Req 21.3)

export function buildReelFeed(
  commits: Redacted<ParsedCommit>[],
  artifacts: Redacted<KiroArtifactSet>,
  sourceDescription: string,
  options?: BuildFeedOptions,
): ReelFeedManifest;                                           // Req 21

export function serializeReelFeed(manifest: ReelFeedManifest): string;     // Req 22.1

export interface ValidationError { path: string; code: string; message: string; } // JSON Pointer path
export type ValidateResult =
  | { ok: true; manifest: ReelFeedManifest }
  | { ok: false; errors: ValidationError[] };
export function validateReelFeed(value: unknown): ValidateResult;          // Req 22.4
export function parseReelFeedJson(text: string): ValidateResult;           // Req 22.6
```

### Public entry (`src/index.ts`) export list

`src/index.ts` re-exports, as named exports: `redactSecrets`, `redactCommits`, `redactKiroFiles`, `parseUnifiedDiff`, `parseGitLog`, `printUnifiedDiff`, `isNoisyPath`, `normalizePath`, `buildCodeWindow`, `scoreHunks`, `parseKiroArtifacts`, `parseFrontMatter`, `printFrontMatter`, `parsePublicRepoUrl`, the GitHub_Mapper functions (`commitsPath`, `commitPath`, `treePath`, `contentsPath`, `mapCommitPayload`, `mapTreePayload`, `mapContentsPayload`), `buildReelFeed`, `serializeReelFeed`, `validateReelFeed`, `parseReelFeedJson`, and all input/output types above. It continues to export `clampFrame` and `CORE_PARSER_NAME` unchanged (Requirement 1.2). Constants `REDACTION_MASK`, `MIN_WINDOW_LINES`, `MAX_WINDOW_LINES` are also exported.

## Data Models

### ReelFeedManifest and the five reel payloads (`schema/types.ts`)

```ts
export interface Composition { width: 1080; height: 1920; fps: 30; } // Composition_Defaults

export type ReelKind =
  | "commit-magic-move" | "bugfix-story" | "spec-to-code"
  | "steering-brain" | "hook-xray";

export type ReelMode = "deterministic" | "narrated";

export interface CodeStep { code: string[]; startLine: number; language: string; } // <= MAX_WINDOW_LINES

export interface Scene {
  kind: string;                 // scene role, e.g. "problem" | "code" | "result"
  durationInFrames: number;     // positive integer
  title?: string;
  text?: string;
  before?: CodeStep;
  after?: CodeStep;
  language?: string;
  inclusion?: InclusionMode;
  fileMatchPattern?: string;
  trigger?: string;
  matcher?: string;
  actionType?: string;
  command?: string;
  narration?: string;           // only valid when mode === "narrated" (Req 22.8/22.9)
}

export interface Reel {
  id: string;                   // deterministic, unique (Req 21.9)
  kind: ReelKind;
  title: string;
  durationInFrames: number;     // sum of scene durations (Req 21.10)
  scenes: Scene[];
}

export interface ReelFeedManifest {
  schemaVersion: 1;
  mode: ReelMode;
  generator: "@kiro-shorts/core-parser";
  composition: Composition;
  source: string;               // input source description
  reels: Reel[];
}
```

The five reel kinds share the `Reel`/`Scene` shape; they differ by which scene fields are populated (`bugfix-story`: problem/code/result; `commit-magic-move`: one code transition; `spec-to-code`: requirement/task-progress/code; `steering-brain`: one scene per steering then agent record; `hook-xray`: one scene per hook). This keeps the schema validator (Requirement 22.7) a single pass over a uniform `Scene`.

### Compiler configuration

The package already extends `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `target: ES2022`, `module: ESNext`, `moduleResolution: bundler`). `src/tsconfig.json` includes only `src`. The `Redacted<T>` brand uses a `unique symbol` phantom field, which `verbatimModuleSyntax` and strict mode accept because it is `declare`-only and never emitted.

## Algorithms

### String ordering (`util/sort.ts`)

`compareCodeUnits(a, b)` returns `-1`, `0`, or `1` using `a < b` / `a > b` on the raw strings, which compares by UTF-16 code units and is locale-independent (Code_Unit_Order, Requirement 1.8). `sortByCodeUnits(items, key)` is a stable sort built on it. No call site uses `localeCompare` (banned, Requirement 1.4).

### Base64 decode (`util/base64.ts`)

Hand-written, no `Buffer`/`atob`. Steps: strip all ASCII whitespace and line breaks; validate the remaining alphabet `[A-Za-z0-9+/]` with up to two trailing `=`; reject a length that is not a multiple of 4 after padding, or interior `=`; map each character to its 6-bit value via a fixed lookup; pack to bytes. Returns `{ ok: true, bytes: number[] }` or `{ ok: false }`. Used by `mapContentsPayload`.

### UTF-8 decode (`util/utf8.ts`)

Hand-written `number[]` (bytes) → `string`. Validates leading-byte/continuation-byte structure for 1–4 byte sequences, rejects overlong encodings, surrogate-range code points (`U+D800`–`U+DFFF`), and code points above `U+10FFFF`, and emits code points with `String.fromCodePoint`. Returns `{ ok: true, text }` or `{ ok: false }`. Invalid base64 or invalid UTF-8 both yield an `invalid-encoding` Exclusion_Record (Requirement 19.7).

### Secret redaction (`redact/`)

`redactSecrets(text, options)` applies rules in the fixed order from Requirement 5.4, then Requirement 3/4 order: **PEM_Block → Connection_String_Password → Env_Assignment → Bearer_Credential → Token_Pattern**. Order matters so a password inside a connection string is not also seen as an env value, and a PEM block is removed before any inner line is examined.

1. **PEM scan first (fail-closed).** Scan for PEM_Begin_Marker. For each, find the first following PEM_End_Marker; replace the whole block (markers included) with one mask, preserving text before the begin marker and after the end marker on the same lines. If a begin marker has no following end marker, return `{ ok: false, reason: "unterminated-pem-block" }` and include no text (Requirement 5.2). `PUBLIC KEY` and `CERTIFICATE` blocks are left untouched (Requirement 5.3).
2. **Connection-string passwords.** Replace the `password` capture in `scheme://user:password@` with the mask, keeping scheme/user/host/port/path (Requirement 4.1).
3. **Env assignments.** If `options.path` is an Env_File, mask the value of every Env_Assignment line. Regardless of path, mask the value when `NAME` is a Sensitive_Name. Empty/whitespace-only values and comment/blank lines are left unchanged (Requirement 3).
4. **Bearer credentials.** On an Authorization_Line, mask the token regardless of length; elsewhere, mask a Bearer token of 16+ characters, keeping the word `Bearer` with its casing and following whitespace (Requirement 4.2, 4.3).
5. **Token patterns.** Replace each provider Token_Pattern match (prefix included) with the mask (Requirement 4.4).

Regex sources live in `redact/patterns.ts` as string constants compiled once at module load (not per call, preserving purity). The mask is the literal `[REDACTED]` for every category (Requirement 4.5). Because the mask contains no `=`, `://`, `Bearer`, or token prefix, re-running redaction on masked output changes nothing, giving idempotence (Requirement 6.1, 6.5).

### Diff parser state machine (`diff/parse-unified-diff.ts`, `diff/hunk.ts`)

CRLF → LF first (Requirement 7.1). The parser walks lines with an explicit state:

```text
SEEK_DIFF ──"diff --git"──▶ IN_HEADER ──"@@"──▶ IN_HUNK ──(context/add/delete)──▶ IN_HUNK
    ▲                           │                   │
    └──────── next "diff --git" ◀───────────────────┘
```

- `IN_HEADER` collects `--- `, `+++ `, `rename from`/`rename to`, `old mode`, `Binary files ... differ`, `GIT binary patch`. `/dev/null` on the `---` side ⇒ `added`; on the `+++` side ⇒ `deleted`; rename lines ⇒ `renamed` (Requirement 7.3–7.5). Binary markers ⇒ `isBinary`, zero hunks (Requirement 7.6). Quoted paths decoded by `unquote-path.ts` for `\\ \" \t \n` and octal `\NNN` as UTF-8 bytes (Requirement 7.7).
- `IN_HUNK` reads a header `@@ -a,b +c,d @@ heading`; a missing count defaults to 1 (Requirement 7.8). Lines prefixed ` `/`+`/`-` map to `context`/`add`/`delete`; a `\ No newline at end of file` marker is attached to the preceding line and excluded from `lines` (Requirement 7.9).
- After a hunk, the counts are validated: the number of Old_Side lines must equal `oldCount` and New_Side lines equal `newCount`. A malformed header or a count mismatch excludes that File_Diff and emits a `malformed-hunk` Parse_Issue with the 1-based line number (Requirement 7.10). No `diff --git` ⇒ zero File_Diffs, zero issues (Requirement 7.11).

`parseGitLog` (`diff/parse-git-log.ts`) splits on `commit <40 hex>` lines (optional ` (decoration)`), reads `Author:`/`Date:`/`Merge:`, de-indents four-space message lines and trims leading/trailing blank lines, and delegates each embedded diff region to `parseUnifiedDiff`. A commit header with no following `Author:` yields empty author fields and a `missing-author` issue (Requirement 8).

`printUnifiedDiff` (`diff/print-unified-diff.ts`) emits `diff --git a/old b/new`, `---`/`+++` lines (`/dev/null` for add/delete), each hunk header with heading, and each line with its prefix and the no-newline marker where recorded. Output uses LF. This printer is the round-trip partner of the parser (Requirement 9).

### Noise filter (`diff/noise.ts`)

`isNoisyPath` runs `normalizePath` first (Requirement 10.7), then: Basename `pnpm-lock.yaml`/`package-lock.json` at any depth ⇒ noisy; any directory segment exactly `dist` ⇒ noisy (`distribution/`, `my-dist/` are not); Basename ending `.min.js` ⇒ noisy; Basename starting `.env` case-insensitively ⇒ noisy except `.env.example` (D1, Requirement 10.4); else not noisy.

### Window selection (`diff/window.ts`)

For a hunk whose Old_Side and New_Side each have `<= MAX_WINDOW_LINES` lines, `codeBefore`/`codeAfter` are all Old_Side/New_Side texts, `truncated = false` (Requirement 11.1). Otherwise the selection rule: start the contiguous line range at the first Changed_Line; extend forward one hunk line at a time toward the last Changed_Line while both sides stay `<= MAX_WINDOW_LINES`; then alternately add one preceding and one following line, stopping when neither fits (Requirement 11.2, 11.3). `truncated = true` iff the selected range omits any Changed_Line (Requirement 11.4). When both sides have `< MIN_WINDOW_LINES` lines, return the full sides unpadded with `belowMinimum = true` (D5, Requirement 11.5). `startLineBefore`/`startLineAfter` are the 1-based original line numbers of the first emitted line on each side (Requirement 11.6); line text is verbatim (Requirement 11.7). The invariant (Requirement 11.8): each side `<= MAX_WINDOW_LINES` lines, and each is a contiguous subsequence of its side's texts.

### Hunk scoring and ranking (`diff/score.ts`)

Category is decided by the first matching rule (Requirement 12.1–12.7):

1. `style` — every Changed_Line pairs with an opposite-kind Changed_Line equal after removing all whitespace.
2. `test` — path has a segment `test`/`tests`/`__tests__`, or Basename contains `.test.`/`.spec.`.
3. `bugfix` — Code_File and commit first line matches whole words `fix|fixes|fixed|bug|bugfix|hotfix` (case-insensitive).
4. `refactor` — Code_File and first line matches `refactor|rename|extract|cleanup`.
5. `logic` — Code_File and a Changed_Line contains a whole-word token from the keyword set or `=>`.
6. `docs`/`config` — non-Code_File by Basename extension.
7. `other` — otherwise.

Score = category weight + `min(changedLineCount, 9)`, weights `bugfix 90, logic 80, refactor 70, test 50, other 40, config 30, docs 20, style 0` (Requirement 12.8). Ranking key (descending score, then ascending) : `score desc`, `commitIndex asc`, `fileDiff.newPath` in Code_Unit_Order, `hunkIndex asc` (Requirement 12.9). The comparator is a total order, so ranking is a permutation and ranking twice is stable (Requirement 12.10).

### Front-matter YAML subset (`kiro/front-matter.ts`)

`parseFrontMatter`: strip an optional leading UTF-8 BOM; require line 1 exactly `---`; read until the next line exactly `---`; the remainder is the body (Requirement 13.1). Inside, accept `key: value` where `key` matches `[A-Za-z_][A-Za-z0-9_-]*` and `value` is a plain scalar, single/double-quoted string, `true`/`false`, or a flow sequence `[a, "b", 'c']`; skip blank and `#` lines (Requirement 13.2). No leading `---` ⇒ empty record, full text as body (Requirement 13.3). No closing `---`, a malformed line, or a duplicate key ⇒ `invalid-front-matter` Parse_Issue with the 1-based line (Requirement 13.4). `printFrontMatter` emits `---`, one `key: value` per entry in insertion order, `---` (Requirement 13.5); quoting is applied when a value needs it so that parsing the output reproduces the record (round-trip, Requirement 13.6).

### Kiro artifact grouping (`kiro/parse-artifacts.ts`)

`normalizePath` every path, then CRLF → LF every content (Requirement 17.4). Deduplicate by Normalized_Path keeping the first and emitting `duplicate-path` (Requirement 17.2). Group `.kiro/specs/<name>/{requirements,design,tasks}.md` into one SpecRecord per `<name>` sorted by name (Requirement 14.1); parse direct-child `.kiro/steering/<file>.md`, `.kiro/agents/<file>.md`, `.kiro/hooks/<file>.json` (Requirements 15, 16). Unmatched paths are ignored without an issue (Requirement 17.3). Because grouping and every list are sorted by Code_Unit_Order, the result is independent of input order (Requirement 17.1). Titles come from the first `# ` heading or the Basename; summaries from the first non-heading/list/table/code paragraph, joined by single spaces and truncated to 279 code units + `…` past 280, without splitting a surrogate pair (Requirement 15.6–15.8).

### Repo URL parsing order (`github/repo-url.ts`)

`parsePublicRepoUrl` trims, then checks rules and returns only the first error in the fixed order `too-long → unsupported-scheme → credentials-not-allowed → unsupported-host → invalid-repo-path` (Requirement 18.13). Parsing is done without `new URL` where it would introduce locale/host quirks; the engine splits scheme, authority, path, query, and fragment with explicit string work. `.git` suffix stripped from repo (Requirement 18.3); trailing `/`, query, and fragment ignored (Requirement 18.4); `canonicalUrl = https://github.com/<owner>/<repo>`; `extraPath` is the remaining segments joined with `/` and prefixed `/`, else `""` (Requirement 18.5, 18.6). Owner/repo validity and reserved owner names per Requirement 18.7, 18.11. Over 2048 chars ⇒ `too-long` (Requirement 18.12). Parsing `canonicalUrl` again yields the same owner/repo with empty `extraPath` (round-trip, Requirement 18.14).

### GitHub payload mapping (`github/mapper.ts`, `github/paths.ts`)

Request-path builders percent-encode owner, repo, ref, and each file-path segment (Requirement 19.1). `mapCommitPayload` reads `sha`, `parents[].sha`, `commit.author.{name,email,date}` (date raw), `commit.message`, and one FileDiff per `files` entry; a `patch` string is parsed with the Requirement 7 rules and the GitHub `status` is mapped (`added→added, removed→deleted, modified→modified, renamed→renamed, copied→added, changed→modified`); a missing `patch` ⇒ zero hunks and `patchUnavailable = true` (Requirement 19.2–19.4). `mapTreePayload` returns Normalized_Paths of `blob` entries matching the Kiro patterns, sorted, with a `tree-truncated` issue when `truncated` is true (Requirement 19.5). `mapContentsPayload` requires `encoding === "base64"`, decodes via `util/base64` then `util/utf8`; any failure ⇒ `invalid-encoding` Exclusion_Record (Requirement 19.6, 19.7). A non-object payload or a missing required field ⇒ `invalid-github-payload` Parse_Issue with the JSON Pointer, never a throw (Requirement 19.8).

### Redaction pipeline and brands (`redact/pipeline.ts`)

`redactKiroFiles` masks each file's full content with its path before parsing (Requirement 20.1). `redactCommits` first drops Noisy_Files, then redacts each commit message, each hunk heading, and the Old_Side and New_Side text of each hunk using `newPath` (or `oldPath` for deleted files) (Requirement 20.2). A PEM block confined to lines of one kind collapses those lines into a single redacted line of that kind (Requirement 20.3); a PEM block spanning kinds excludes the File_Diff with `pem-block-spans-line-kinds` (Requirement 20.4). A Secret_Redactor failure excludes the whole Content_Segment with its reason (Requirement 20.5); an excluded commit message becomes `""` while successfully redacted File_Diffs are kept (Requirement 20.6). Exclusion_Records are sorted by commit index then path (Requirement 20.7). Brands `Redacted<ParsedCommit>` / `Redacted<KiroFile>` / `Redacted<KiroArtifactSet>` are minted only here, so `buildReelFeed` cannot be called with unredacted data (Requirement 20.8).

### Deterministic id and ordering (`feed/reel-ids.ts`, `feed/build-feed.ts`)

Reel `id` is derived only from Reel_Kind plus input data: commit SHA, Normalized_Path, hunk index, or spec name (Requirement 21.9); ids are deduplicated by construction and asserted unique. Reels are ordered by Reel_Kind (`commit-magic-move, bugfix-story, spec-to-code, steering-brain, hook-xray`), then by Hunk ranking order within the commit kinds, then spec name in Code_Unit_Order (Requirement 21.8). Each scene gets a positive integer `durationInFrames`; each reel's duration is the sum of its scenes (Requirement 21.10). Code-scene `language` comes from the fixed extension table, `text` for misses (Requirement 21.11). Zero commits and an empty artifact set ⇒ empty reel list (Requirement 21.12). No LLM or network calls occur anywhere (Requirement 21.13). Commit-to-spec linking: a commit changing a file under `.kiro/specs/<name>/`, or whose message contains `<name>` as a case-insensitive whole word, links to that spec (Requirement 21.5).

### Canonical JSON serialization (`schema/serialize.ts`)

`serializeReelFeed` writes keys in a fixed schema-defined order (not insertion or sorted order), two-space indentation, LF line endings, and exactly one trailing newline (Requirement 22.1). A hand-written emitter walks the typed manifest in schema order so that deeply equal manifests produce byte-identical text (Requirement 22.3) and the serializer/`parseReelFeedJson` pair round-trips (Requirement 22.2).

### Hand-written schema validator (`schema/validate.ts`)

`validateReelFeed(value)` walks the value depth-first and collects up to 100 Validation_Errors in document order (Requirement 22.5), each with a JSON Pointer path. It checks: `schemaVersion` known, each reel `kind` known, required fields present, field types correct, reel `id` unique, `durationInFrames` a positive integer equal to the sum of scene durations, no code step over `MAX_WINDOW_LINES` lines, and composition exactly the Composition_Defaults (Requirement 22.7). `mode: narrated` allows an optional `narration` string `<= 500` chars per scene (Requirement 22.8); a `narration` field under `mode: deterministic` is a `narration-in-deterministic-mode` error (Requirement 22.9). Every string is re-run through the Secret_Redactor; if it changes or fails, an `unredacted-secret` error is emitted at that path with the value omitted from the message (Requirement 22.10). `parseReelFeedJson` wraps `JSON.parse` in a try/catch and returns a single `invalid-json` error at path `""` on failure (Requirement 22.6).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The properties below were derived from the prework analysis. Acceptance criteria that describe one specific behavior (most of Requirements 3–5, 7–8, 10–16, 18–19, 21–22) are validated by example and edge-case unit tests in the Testing Strategy; the universally quantified guarantees are captured here.

### Property 1: Redaction is idempotent

*For any* text and optional path for which `redactSecrets` succeeds, applying `redactSecrets` to its own output with the same path returns the identical text.

**Validates: Requirements 6.1, 6.5**

### Property 2: No generated secret survives redaction

*For any* text built by embedding generated Secrets of every category (env values, connection-string passwords, bearer tokens, provider tokens, PEM blocks) into benign filler separated by whitespace or newlines, the `redactSecrets` output contains zero occurrences of any generated Secret value.

**Validates: Requirements 6.2, 3.1, 3.2, 4.1, 4.2, 4.3, 4.4, 5.1**

### Property 3: Benign text is preserved

*For any* text that contains no Env_Assignment with a Sensitive_Name, no Connection_String_Password, no PEM_Begin_Marker, no Bearer_Credential, and no Token_Pattern match, `redactSecrets` returns the input unchanged when `options.path` is absent or not an Env_File.

**Validates: Requirements 6.3**

### Property 4: Redaction preserves line count without PEM

*For any* text that contains no PEM_Block and for which `redactSecrets` succeeds, the output has the same number of lines as the input.

**Validates: Requirements 6.4**

### Property 5: Path normalization is idempotent

*For any* path, applying `normalizePath` to an already Normalized_Path returns the same string.

**Validates: Requirements 2.2**

### Property 6: Public functions never throw on malformed input

*For any* string or arbitrary JSON-like value passed to a Public_API function, the function completes without throwing and returns a structured result (success value, Parse_Issues, Validation_Errors, or a failure reason code).

**Validates: Requirements 1.7**

### Property 7: Public functions are deterministic

*For any* input, calling a representative pure Public_API function twice with deeply equal inputs returns deeply equal outputs.

**Validates: Requirements 1.6**

### Property 8: Diff print/parse round-trip from model

*For any* valid File_Diff list, parsing the `printUnifiedDiff` output with `parseUnifiedDiff` produces File_Diffs deeply equal to the original list.

**Validates: Requirements 9.2**

### Property 9: Diff parse/print/parse round-trip from text

*For any* Raw_Diff_Text accepted by `parseUnifiedDiff` with no Parse_Issues, parsing, printing, and parsing again produces File_Diffs deeply equal to the first parse result.

**Validates: Requirements 9.3**

### Property 10: Front-matter round-trip

*For any* valid Front_Matter record, parsing the `printFrontMatter` output produces a record deeply equal to the original.

**Validates: Requirements 13.6**

### Property 11: Kiro parsing is input-order independent

*For any* File_Map, `parseKiroArtifacts` produces deeply equal Kiro_Artifact_Sets for any permutation of the File_Map entries that preserves Normalized_Paths and contents.

**Validates: Requirements 17.1**

### Property 12: Code window invariant

*For any* Hunk, the resulting Code_Window has at most Max_Window_Lines lines on each side, `codeBefore` is a contiguous subsequence of the Old_Side texts, and `codeAfter` is a contiguous subsequence of the New_Side texts.

**Validates: Requirements 11.8**

### Property 13: Scoring ranking is a stable total order

*For any* list of score inputs, `scoreHunks` returns a permutation of the input list, and ranking the ranked list again returns the same order.

**Validates: Requirements 12.10**

### Property 14: Repo URL round-trip

*For any* valid owner and repo pair, parsing the returned `canonicalUrl` returns the same owner and repo with an empty `extraPath`.

**Validates: Requirements 18.14**

### Property 15: Base64 and UTF-8 decoding round-trip

*For any* string of valid Unicode code points, encoding it to UTF-8 bytes and base64, then base64-decoding and UTF-8-decoding, reproduces the original string.

**Validates: Requirements 19.6**

### Property 16: End-to-end no secret leaks into the manifest

*For any* Parsed_Commits and File_Maps containing generated Secrets, the serialized ReelFeedManifest produced by redacting, building, and serializing contains zero occurrences of any generated Secret value.

**Validates: Requirements 20.9**

### Property 17: Reel feed building is deterministic

*For any* redacted commits and redacted Kiro_Artifact_Set, building the reel feed twice from deeply equal inputs produces deeply equal ReelFeedManifests.

**Validates: Requirements 1.6, 21.1**

### Property 18: Manifest serialize/parse round-trip

*For any* ReelFeedManifest produced by the Reel_Feed_Builder, `parseReelFeedJson` applied to the `serializeReelFeed` output returns `{ ok: true, manifest }` with a manifest deeply equal to the original.

**Validates: Requirements 22.2**

### Property 19: Serializer is byte-stable

*For any* ReelFeedManifest, serializing two deeply equal manifests produces byte-identical text.

**Validates: Requirements 22.3**

### Property 20: A single schema violation is always rejected

*For any* valid ReelFeedManifest with exactly one injected schema violation, `validateReelFeed` returns `{ ok: false }` with a Validation_Error whose JSON Pointer path points at the violated value.

**Validates: Requirements 22.11**

## Error Handling

The engine distinguishes three kinds of abnormal input, and never uses exceptions for control flow:

- **Recoverable parse problems** produce a `ParseIssue` (`{ code, message, path?, line? }`) collected in the result alongside whatever was successfully parsed. Examples: `malformed-hunk`, `missing-author`, `invalid-front-matter`, `unknown-inclusion`, `invalid-hook-file`, `invalid-hook-entry`, `duplicate-path`, `tree-truncated`, `invalid-github-payload`. The caller receives both the good data and the issues.
- **Fail-closed exclusions** drop an entire Content_Segment rather than risk leaking or emitting corrupt data, and record an `ExclusionRecord` (`{ segmentKind, path, reason }`). Examples: `unterminated-pem-block`, `pem-block-spans-line-kinds`, `invalid-encoding`, and any Secret_Redactor failure during the pipeline. An excluded commit message becomes `""` while cleanly redacted File_Diffs survive (Requirement 20.6).
- **Validation errors** from the schema validator are `ValidationError` (`{ path, code, message }`) with an RFC 6901 JSON Pointer `path`, reported in depth-first document order up to 100 (Requirement 22.5). `invalid-json` uses path `""`. The `unredacted-secret` error omits the offending value from its message (Requirement 22.10).

Every Public_API function returns rather than throws for malformed input (Requirement 1.7, Property 6). Internal helpers that could throw (`JSON.parse`, `String.fromCodePoint`) are wrapped and converted to the result types above. Because the engine does no I/O, there are no I/O errors to handle.

## Testing Strategy

### Tooling

- **Runner:** Vitest in single-run mode (`vitest run`); never watch mode. Already pinned at `vitest@4.1.12`.
- **Property library:** fast-check, already pinned at `fast-check@4.11.0`. Every property test runs with `numRuns: 100` minimum.
- **No new dependencies.** Tests use only the installed devDependencies (`vitest`, `fast-check`, `@types/node`, `typescript`). This keeps decision D6 (zero runtime dependencies) and adds no new devDependencies.

### Test layout

Tests live under `packages/core-parser/test/`, in subfolders mirroring `src/`:

```text
test/
├── util/        sort, base64, utf8, result
├── paths/       normalize
├── redact/      env, connection, bearer, token, pem, redact-secrets, pipeline
├── diff/        parse-unified-diff, parse-git-log, print, noise, window, score
├── kiro/        front-matter, spec, steering-agent, hooks, parse-artifacts
├── github/      repo-url, paths, mapper
├── feed/        build-feed, reel-ids, scenes
├── schema/      serialize, validate
└── guards/      banned-apis.test.ts, source-line-limit.test.ts
```

The existing `test/workspace/` and `test/clamp-frame*.ts` suites are unchanged. New tests import from `../../src/...` the same way existing tests do.

### Dual testing approach

- **Property tests** (`*.property.test.ts`, fast-check) implement Properties 1–20, one property per test, each tagged with a comment:

  `// Feature: core-parser-engine, Property N: <property text>`

  followed by a `// Validates: Requirements X.Y` line. Each test runs `numRuns: 100`.
- **Unit tests** (`*.test.ts`) cover the example and edge-case acceptance criteria that are not universally quantified: all specific redaction shapes (Requirements 3–5), diff parsing rules and malformed/binary/quoted-path edges (Requirement 7–8), noise classification (Requirement 10), window branches (Requirement 11.1–11.7), scoring categories and weights (Requirement 12.1–12.8), front-matter specifics (Requirement 13.1–13.5), Kiro parsing specifics and edges (Requirements 14–17 non-property clauses), URL accept/reject and first-error ordering (Requirement 18), GitHub mapping (Requirement 19 non-property clauses), pipeline specifics (Requirement 20.2–20.8), builder specifics (Requirement 21), and validator outcomes (Requirement 22.1, 22.4–22.10).

### Guard tests (Requirements 1.4, 1.5)

Two guard tests read every file under `packages/core-parser/src/` with `@types/node` `fs`:

- `guards/banned-apis.test.ts` asserts no file contains the banned globals (`fetch`, `XMLHttpRequest`, `window`, `document`, `localStorage`, `new Date`, `Date.now`, `performance.now`, `Math.random`, `crypto`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `Intl`, `localeCompare`) or imports of `react`, `react-dom`, `vite`, or any `node:` module.
- `guards/source-line-limit.test.ts` asserts every `src/` file is 250 lines or fewer.

These are smoke-style single-pass scans (no input variation), consistent with the prework classification.

### Typechecking the tests

`packages/core-parser/tsconfig.json` includes only `src`, so `tsc --noEmit` does not typecheck the `test/` tree today. This design **adds `packages/core-parser/test/tsconfig.json`** (`extends: ../../tsconfig.base.json`, `noEmit: true`, `types: ["node"]`, `include: ["."]`) and changes the package `typecheck` script to `tsc --noEmit && tsc --noEmit -p test/tsconfig.json`. Rationale: the test suite is large and property-heavy, and typechecking it catches generator/signature drift that would otherwise only surface at runtime; the cost is one extra `tsc` invocation. The `build` script stays `tsc` (src only) so `dist/` is unaffected. This is the only change to existing package configuration and does not alter `dist/` output or the Public_API.
