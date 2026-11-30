# Implementation Plan: Core Parser Engine

## Overview

Build the `@kiro-shorts/core-parser` parsing engine bottom-up, so every stage is built on already-tested foundations. First the shared utilities (ordering, base64, UTF-8, result types) and path normalization, then secret redaction, then diff parsing with noise filtering, window building, and scoring, then the `.kiro/` artifact parsers, then GitHub URL parsing and payload mapping, then the redaction pipeline with the branded `Redacted<T>` types, then the deterministic feed builder with the schema serializer and validator, and finally the `src/index.ts` export surface and the package-boundary guard tests.

Every file stays at 250 lines or fewer and splits into focused modules as it approaches the limit. The package keeps zero runtime dependencies (D6): base64, UTF-8, front-matter YAML, and schema validation are hand-written. No `src/` file uses a banned global or imports a `node:` module, `react`, `react-dom`, or `vite`. Tests use only the installed devDependencies (`vitest`, `fast-check`, `@types/node`, `typescript`) and run with `vitest run`. Property tests use fast-check with `numRuns: 100` and are tagged `// Feature: core-parser-engine, Property N: ...`.

Property tests are required for this spec (the user asked for them explicitly), so they are not marked optional.

A new `packages/core-parser/test/tsconfig.json` is added and wired into the `typecheck` script, because the package's `src/tsconfig.json` includes only `src` and would otherwise leave the large test tree untypechecked.

## Tasks

- [x] 1. Shared utilities and result types
  - [x] 1.1 Create `util/result.ts` and `util/sort.ts`
    - `result.ts`: `Result<T, E>`, `ParseIssue`, `ExclusionRecord`, and small `ok`/`err` constructors
    - `sort.ts`: `compareCodeUnits` (using `<`/`>` on strings) and a stable `sortByCodeUnits`; no `localeCompare`
    - _Requirements: 1.7, 1.8_

  - [x] 1.2 Write property test for Code_Unit_Order sort stability
    - File: `test/util/sort.property.test.ts`
    - **Property 13 support: sort is a stable total order**
    - For any string list, assert `sortByCodeUnits` output is a permutation of the input and sorting the sorted list is identical
    - **Validates: Requirements 1.8**

  - [x] 1.3 Create `util/base64.ts` and `util/utf8.ts`
    - `base64.ts`: `decodeBase64(text)` tolerating embedded line breaks, validating alphabet and padding, returning `{ ok, bytes }`
    - `utf8.ts`: `decodeUtf8(bytes)` validating 1–4 byte sequences, rejecting overlong, surrogate, and out-of-range code points, returning `{ ok, text }`; plus matching `encodeUtf8` and `encodeBase64` test helpers exported for round-trip tests
    - _Requirements: 1.4, 19.6, 19.7_

  - [x] 1.4 Write property test for base64/UTF-8 round-trip
    - File: `test/util/encoding.property.test.ts`
    - **Property 15: Base64 and UTF-8 decoding round-trip**
    - Generate code-point strings; assert `decodeUtf8(decodeBase64(encodeBase64(encodeUtf8(s)))) === s`; include a rejection case for invalid base64 and invalid UTF-8
    - **Validates: Requirements 19.6**

  - [x] 1.5 Write unit tests for encoding edge cases
    - File: `test/util/encoding.test.ts`
    - Cover padding variants, interior `=`, non-alphabet characters, overlong sequences, and lone surrogates
    - _Requirements: 19.7_

- [x] 2. Path normalization
  - [x] 2.1 Create `paths/normalize.ts` and `paths/index.ts`
    - `normalizePath` (backslash → `/`, strip leading `./`, collapse `//`), `basename`, `isEnvFile`
    - _Requirements: 2.1, 2.3_

  - [x] 2.2 Write property test for path normalization idempotence
    - File: `test/paths/normalize.property.test.ts`
    - **Property 5: Path normalization is idempotent**
    - **Validates: Requirements 2.2**

  - [x] 2.3 Write unit tests for normalizePath examples
    - File: `test/paths/normalize.test.ts`
    - Windows paths, `./` prefixes, repeated slashes, and `.env`/`.env.example` basename cases
    - _Requirements: 2.1_

- [x] 3. Secret redaction
  - [x] 3.1 Create `redact/patterns.ts` and category modules
    - `patterns.ts`: `REDACTION_MASK` and shared regex sources compiled once
    - `env.ts`, `connection.ts`, `bearer.ts`, `token.ts`, `pem.ts`: one Secret category each, each exporting a pure redaction step
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.3_

  - [x] 3.2 Create `redact/redact-secrets.ts` and `redact/index.ts`
    - `redactSecrets(text, options?)` applying rules in order PEM → connection → env → bearer → token, failing closed on an unterminated PEM block
    - _Requirements: 5.2, 5.4_

  - [x] 3.3 Write property test for redaction idempotence
    - File: `test/redact/redact-secrets.property.test.ts`
    - **Property 1: Redaction is idempotent**
    - **Validates: Requirements 6.1, 6.5**

  - [x] 3.4 Write property test for zero secret leakage
    - File: `test/redact/no-leak.property.test.ts`
    - **Property 2: No generated secret survives redaction**
    - Generators for each Secret category embedded in benign filler; assert no generated value appears in the output
    - **Validates: Requirements 6.2**

  - [x] 3.5 Write property test for benign-text preservation
    - File: `test/redact/benign.property.test.ts`
    - **Property 3: Benign text is preserved**
    - **Validates: Requirements 6.3**

  - [x] 3.6 Write property test for line-count preservation
    - File: `test/redact/line-count.property.test.ts`
    - **Property 4: Redaction preserves line count without PEM**
    - **Validates: Requirements 6.4**

  - [x] 3.7 Write unit tests for each redaction category and ordering
    - File: `test/redact/redact-secrets.test.ts`
    - Env name/value, quoted and commented values, empty values; connection-string password; bearer length threshold and Authorization line; each token prefix; PEM whole-block, PUBLIC KEY/CERTIFICATE untouched, unterminated PEM fail-closed; rule-order interactions
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.3, 5.4_

- [x] 4. Checkpoint: utilities, paths, and redaction
  - Run `pnpm --filter @kiro-shorts/core-parser test`, `pnpm typecheck`, and `pnpm build` from the root. All must exit `0`.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 1.6, 1.7_

- [x] 5. Diff parsing, noise, windows, and scoring
  - [x] 5.1 Create `diff/unquote-path.ts` and `diff/hunk.ts`
    - `unquote-path.ts`: decode C-style quoted paths (`\\ \" \t \n`, octal `\NNN` as UTF-8)
    - `hunk.ts`: hunk header parse (default count 1), body line parse, no-newline marker handling, and Old_Side/New_Side count validation
    - _Requirements: 7.7, 7.8, 7.9, 7.10_

  - [x] 5.2 Create `diff/parse-unified-diff.ts`
    - `parseUnifiedDiff` state machine: CRLF→LF, one File_Diff per `diff --git`, add/delete/rename/binary detection, `malformed-hunk` issues, empty input → zero diffs
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.11_

  - [x] 5.3 Create `diff/parse-git-log.ts`
    - `parseGitLog`: split on `commit <40 hex>`, read Author/Date/Merge, de-indent messages, attach diffs, `missing-author` issue, store raw date
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6_

  - [x] 5.4 Create `diff/print-unified-diff.ts` and `diff/index.ts`
    - `printUnifiedDiff`: emit headers, `---`/`+++`, hunk headers and lines with prefixes and no-newline markers, LF endings
    - _Requirements: 9.1_

  - [x] 5.5 Write property test for diff print/parse round-trip from model
    - File: `test/diff/round-trip-model.property.test.ts`
    - **Property 8: Diff print/parse round-trip from model**
    - fast-check generator for valid File_Diff lists
    - **Validates: Requirements 9.2**

  - [x] 5.6 Write property test for diff parse/print/parse round-trip from text
    - File: `test/diff/round-trip-text.property.test.ts`
    - **Property 9: Diff parse/print/parse round-trip from text**
    - **Validates: Requirements 9.3**

  - [x] 5.7 Write unit tests for diff parsing edges
    - File: `test/diff/parse-unified-diff.test.ts` and `test/diff/parse-git-log.test.ts`
    - Add/delete/rename/binary, quoted paths, default counts, no-newline marker, malformed hunk line numbers, empty input; git-log author/date/message/merge and missing-author
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6_

  - [x] 5.8 Create `diff/noise.ts`
    - `isNoisyPath`: lockfiles, `dist` directory segment, `.min.js`, `.env*` except `.env.example`, after `normalizePath`
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.7_

  - [x] 5.9 Write unit tests for the noise filter
    - File: `test/diff/noise.test.ts`
    - Noisy and not-noisy tables including `distribution/`, `my-dist/`, nested `dist`, and `.env.example`
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.7_

  - [x] 5.10 Create `diff/window.ts`
    - `buildCodeWindow`: full window under Max, selection rule around the first Changed_Line, `truncated` and `belowMinimum` flags, 1-based start lines, verbatim text
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7_

  - [x] 5.11 Write property test for the window invariant
    - File: `test/diff/window.property.test.ts`
    - **Property 12: Code window invariant**
    - **Validates: Requirements 11.8**

  - [x] 5.12 Write unit tests for window branches
    - File: `test/diff/window.test.ts`
    - Below-minimum, exactly Max, over Max with truncation, start-line correctness
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7_

  - [x] 5.13 Create `diff/score.ts`
    - `scoreHunks`: category rules in priority order, weight + `min(changed, 9)` score, ranking by score/commit/newPath/hunk index
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9_

  - [x] 5.14 Write property test for scoring ranking order
    - File: `test/diff/score.property.test.ts`
    - **Property 13: Scoring ranking is a stable total order**
    - **Validates: Requirements 12.10**

  - [x] 5.15 Write unit tests for scoring categories and weights
    - File: `test/diff/score.test.ts`
    - One crafted hunk per category and the score arithmetic, plus tie-break ordering
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9_

- [x] 6. Checkpoint: diff pipeline
  - Run `pnpm --filter @kiro-shorts/core-parser test`, `pnpm typecheck`, and `pnpm build` from the root. All must exit `0`.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 1.6, 1.7_

- [x] 7. Kiro artifact parsing
  - [x] 7.1 Create `kiro/front-matter.ts`
    - `parseFrontMatter` (YAML subset: scalars, quoted strings, booleans, flow sequences; BOM; `invalid-front-matter` issues) and `printFrontMatter`
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_

  - [x] 7.2 Write property test for front-matter round-trip
    - File: `test/kiro/front-matter.property.test.ts`
    - **Property 10: Front-matter round-trip**
    - **Validates: Requirements 13.6**

  - [x] 7.3 Write unit tests for front-matter parsing
    - File: `test/kiro/front-matter.test.ts`
    - Missing closing `---`, malformed line, duplicate key, no front matter, flow sequences, BOM
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_

  - [x] 7.4 Create `kiro/markdown.ts` and `kiro/spec.ts`
    - `markdown.ts`: first-heading title, summary paragraph extraction with 279-code-unit truncation
    - `spec.ts`: requirements, design (sections + properties + validates), and tasks (checkbox, optional flag, level, requirement IDs) parsing
    - _Requirements: 14.2, 14.3, 14.4, 14.6, 15.6, 15.7, 15.8_

  - [x] 7.5 Create `kiro/steering-agent.ts` and `kiro/hooks.ts`
    - `steering-agent.ts`: steering records (inclusion mode, `unknown-inclusion`) and agent records (name resolution)
    - `hooks.ts`: hook JSON parsing, `invalid-hook-file`/`invalid-hook-entry`, `knownTrigger`
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 16.1, 16.2, 16.3, 16.4, 16.5_

  - [x] 7.6 Create `kiro/parse-artifacts.ts` and `kiro/index.ts`
    - `parseKiroArtifacts`: normalize paths, CRLF→LF, dedupe (`duplicate-path`), group specs, collect steering/agents/hooks, sort by Code_Unit_Order, ignore unmatched, exclude files with `invalid-front-matter`
    - _Requirements: 14.1, 14.5, 15.9, 17.2, 17.3, 17.4_

  - [x] 7.7 Write property test for input-order independence
    - File: `test/kiro/order-independence.property.test.ts`
    - **Property 11: Kiro parsing is input-order independent**
    - **Validates: Requirements 17.1**

  - [x] 7.8 Write unit tests for artifact parsing
    - File: `test/kiro/parse-artifacts.test.ts`
    - Spec grouping with a missing file, requirement/design/task extraction, steering inclusion modes and unknown, agent name resolution, hook triggers and invalid entries, duplicate path, unmatched path ignored
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8, 15.9, 16.1, 16.2, 16.3, 16.4, 16.5, 17.2, 17.3, 17.4_

- [x] 8. GitHub URL parsing and payload mapping
  - [x] 8.1 Create `github/repo-url.ts`
    - `parsePublicRepoUrl`: trim, length cap, scheme/credentials/host/path checks in fixed first-error order, `.git` strip, `extraPath`, reserved owners, owner/repo validity
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.8, 18.9, 18.10, 18.11, 18.12, 18.13_

  - [x] 8.2 Write property test for repo URL round-trip
    - File: `test/github/repo-url.property.test.ts`
    - **Property 14: Repo URL round-trip**
    - Generate valid owner/repo pairs, build the canonical URL, parse it back
    - **Validates: Requirements 18.14**

  - [x] 8.3 Write unit tests for URL accept/reject and error ordering
    - File: `test/github/repo-url.test.ts`
    - Each error code, first-error-wins ordering, `.git` suffix, trailing slash/query/fragment, `/tree/main` extraPath
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.8, 18.9, 18.10, 18.11, 18.12, 18.13_

  - [x] 8.4 Create `github/paths.ts` and `github/mapper.ts` and `github/index.ts`
    - `paths.ts`: percent-encoded request path builders for commits, one commit, recursive tree, and contents
    - `mapper.ts`: `mapCommitPayload`, `mapTreePayload`, `mapContentsPayload` with status mapping, `patchUnavailable`, `tree-truncated`, base64/UTF-8 decode, `invalid-encoding`, `invalid-github-payload`
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7, 19.8_

  - [x] 8.5 Write unit tests for GitHub mapping
    - File: `test/github/mapper.test.ts`
    - Commit mapping and status table, missing patch, tree filtering and truncation, base64 contents, invalid encoding, malformed payloads returning issues without throwing
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7, 19.8_

- [x] 9. Redaction pipeline and branded redacted types
  - [x] 9.1 Create `redact/pipeline.ts`
    - `Redacted<T>` brand (minted only here), `redactCommits` (drop noisy, redact message/heading/sides, PEM-in-single-kind collapse, PEM-span exclusion, fail-closed exclusions, sorted records), `redactKiroFiles`, and `parseRedactedArtifacts`
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 20.7, 20.8_

  - [x] 9.2 Write unit tests for the redaction pipeline
    - File: `test/redact/pipeline.test.ts`
    - Noisy-file drop, message/heading/side redaction, PEM single-kind collapse, PEM spanning kinds exclusion, failed-segment exclusion, empty commit message, record ordering
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 20.7_

- [x] 10. Checkpoint: kiro, github, and pipeline
  - Run `pnpm --filter @kiro-shorts/core-parser test`, `pnpm typecheck`, and `pnpm build` from the root. All must exit `0`.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 1.6, 1.7_

- [x] 11. Schema types, serializer, and validator
  - [x] 11.1 Create `schema/types.ts` and `schema/language-table.ts`
    - `ReelFeedManifest`, `Reel`, `Scene`, `CodeStep`, `Composition`, `ReelKind`, `ReelMode` types; fixed extension→language table
    - _Requirements: 21.1, 21.11, 22.7_

  - [x] 11.2 Create `schema/serialize.ts`
    - `serializeReelFeed`: fixed schema key order, two-space indent, LF endings, one trailing newline, byte-stable
    - _Requirements: 22.1_

  - [x] 11.3 Create `schema/validate.ts` and `schema/index.ts`
    - `validateReelFeed` and `parseReelFeedJson`: depth-first errors with JSON Pointer paths (max 100), all Requirement 22.7 checks, narrated/deterministic narration rules, `unredacted-secret` via the Secret_Redactor, `invalid-json`
    - _Requirements: 22.4, 22.5, 22.6, 22.7, 22.8, 22.9, 22.10_

  - [x] 11.4 Write unit tests for serializer and validator
    - File: `test/schema/serialize.test.ts` and `test/schema/validate.test.ts`
    - Canonical key order/indent/newline; each Validation_Error code; narration mode rules; `unredacted-secret` omitting the value; `invalid-json`
    - _Requirements: 22.1, 22.4, 22.5, 22.6, 22.7, 22.8, 22.9, 22.10_

  - [x] 11.5 Write property test for serialize/parse round-trip
    - File: `test/schema/round-trip.property.test.ts`
    - **Property 18: Manifest serialize/parse round-trip**
    - **Validates: Requirements 22.2**

  - [x] 11.6 Write property test for byte-stable serialization
    - File: `test/schema/byte-stable.property.test.ts`
    - **Property 19: Serializer is byte-stable**
    - **Validates: Requirements 22.3**

  - [x] 11.7 Write property test for single-violation rejection
    - File: `test/schema/violation.property.test.ts`
    - **Property 20: A single schema violation is always rejected**
    - Generate a valid manifest, inject one violation, assert rejection with a pointing path
    - **Validates: Requirements 22.11**

- [x] 12. Reel feed builder
  - [x] 12.1 Create `feed/reel-ids.ts` and `feed/scenes.ts`
    - `reel-ids.ts`: deterministic id derivation from kind + input data
    - `scenes.ts`: per-kind scene builders (bugfix-story, commit-magic-move, spec-to-code, steering-brain, hook-xray) and scene durations
    - _Requirements: 21.2, 21.4, 21.6, 21.7, 21.9, 21.10, 21.11_

  - [x] 12.2 Create `feed/build-feed.ts` and `feed/index.ts`
    - `buildReelFeed`: accept only branded redacted inputs, build reels per kind, commit-to-spec linking, `maxCommitReels` default 10, reel ordering, empty-input empty feed, zero LLM/network
    - _Requirements: 21.1, 21.3, 21.5, 21.8, 21.12, 21.13_

  - [x] 12.3 Write property test for feed determinism
    - File: `test/feed/determinism.property.test.ts`
    - **Property 17: Reel feed building is deterministic**
    - **Validates: Requirements 1.6, 21.1**

  - [x] 12.4 Write property test for end-to-end no secret leak
    - File: `test/feed/no-leak-e2e.property.test.ts`
    - **Property 16: End-to-end no secret leaks into the manifest**
    - Generate commits and File_Maps with embedded secrets, run redact → build → serialize, scan the text
    - **Validates: Requirements 20.9**

  - [x] 12.5 Write unit tests for the feed builder
    - File: `test/feed/build-feed.test.ts`
    - One reel per kind, ordering across kinds, commit-to-spec linking, `maxCommitReels` cap, empty input, id uniqueness, duration sums
    - _Requirements: 21.2, 21.3, 21.4, 21.5, 21.6, 21.7, 21.8, 21.9, 21.10, 21.11, 21.12_

- [x] 13. Public API surface
  - [x] 13.1 Update `packages/core-parser/src/index.ts`
    - Re-export every Public_API function and type from the folder modules; keep `clampFrame` and `CORE_PARSER_NAME` unchanged; export `REDACTION_MASK`, `MIN_WINDOW_LINES`, `MAX_WINDOW_LINES`
    - _Requirements: 1.1, 1.2, 1.3_

  - [x] 13.2 Write property test for public-function determinism and no-throw
    - File: `test/public-api.property.test.ts`
    - **Property 6: Public functions never throw on malformed input** and **Property 7: Public functions are deterministic**
    - Feed arbitrary strings/values to representative Public_API functions; assert no throw and twice-equal outputs
    - **Validates: Requirements 1.6, 1.7**

  - [x] 13.3 Write a unit test for the export surface
    - File: `test/public-api.test.ts`
    - Assert every required named export is present and `clampFrame`/`CORE_PARSER_NAME` keep their behavior
    - _Requirements: 1.1, 1.2_

- [x] 14. Package-boundary guard tests and test typechecking
  - [x] 14.1 Add `packages/core-parser/test/tsconfig.json` and wire it into `typecheck`
    - `extends: ../../tsconfig.base.json`, `noEmit: true`, `types: ["node"]`, `include: ["."]`; change the package `typecheck` script to `tsc --noEmit && tsc --noEmit -p test/tsconfig.json`; leave `build` as `tsc`
    - _Requirements: 1.5_

  - [x] 14.2 Write the banned-API guard test
    - File: `test/guards/banned-apis.test.ts`
    - Read every `src/` file; assert none contains a banned global or an import of `react`, `react-dom`, `vite`, or a `node:` module
    - _Requirements: 1.4_

  - [x] 14.3 Write the source line-limit guard test
    - File: `test/guards/source-line-limit.test.ts`
    - Read every `src/` file; assert 250 lines or fewer
    - _Requirements: 1.5_

- [x] 15. Final checkpoint: full workspace verification
  - Run `pnpm typecheck`, `pnpm build`, and `pnpm test` from the root. All must exit `0`, including the new test-tree typecheck and every property and guard test.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 1.4, 1.5, 1.6, 1.7_

## Notes

- Property tests are required for this spec and run with fast-check at `numRuns: 100`. They are not marked optional even though they are test sub-tasks, because the user asked for them explicitly.
- Unit test sub-tasks are marked optional with `*`; they add example and edge-case coverage on top of the required property tests and specific behavior already pinned in the design.
- Every test file lives under `packages/core-parser/test/` in a subfolder mirroring `src/`, uses only installed devDependencies, and runs under `vitest run`.
- The only change to existing configuration is adding `test/tsconfig.json` and extending the `typecheck` script (task 14.1); `dist/` output and the existing `build` script are unaffected.
- Checkpoints (tasks 4, 6, 10, 15) verify the workspace builds, typechecks, and tests cleanly at each milestone.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3"] },
    { "id": 2, "tasks": ["1.4", "1.5", "2.1"] },
    { "id": 3, "tasks": ["2.2", "2.3", "3.1"] },
    { "id": 4, "tasks": ["3.2"] },
    { "id": 5, "tasks": ["3.3", "3.4", "3.5", "3.6", "3.7"] },
    { "id": 6, "tasks": ["4"] },
    { "id": 7, "tasks": ["5.1"] },
    { "id": 8, "tasks": ["5.2", "5.3"] },
    { "id": 9, "tasks": ["5.4", "5.8", "5.10", "5.13"] },
    { "id": 10, "tasks": ["5.5", "5.6", "5.7", "5.9", "5.11", "5.12", "5.14", "5.15"] },
    { "id": 11, "tasks": ["6"] },
    { "id": 12, "tasks": ["7.1", "7.4", "7.5"] },
    { "id": 13, "tasks": ["7.6"] },
    { "id": 14, "tasks": ["7.2", "7.3", "7.7", "7.8", "8.1", "8.4"] },
    { "id": 15, "tasks": ["8.2", "8.3", "8.5", "9.1"] },
    { "id": 16, "tasks": ["9.2"] },
    { "id": 17, "tasks": ["10"] },
    { "id": 18, "tasks": ["11.1"] },
    { "id": 19, "tasks": ["11.2", "11.3"] },
    { "id": 20, "tasks": ["11.4", "11.5", "11.6", "11.7", "12.1"] },
    { "id": 21, "tasks": ["12.2"] },
    { "id": 22, "tasks": ["12.3", "12.4", "12.5"] },
    { "id": 23, "tasks": ["13.1"] },
    { "id": 24, "tasks": ["13.2", "13.3", "14.1", "14.2", "14.3"] },
    { "id": 25, "tasks": ["15"] }
  ]
}
```
