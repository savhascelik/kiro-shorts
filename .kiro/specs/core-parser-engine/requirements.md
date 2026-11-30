# Requirements Document

## Introduction

This spec defines the parsing engine inside `@kiro-shorts/core-parser`. The engine turns raw repository input (unified git diffs, `git log -p` patches, `.kiro/` artifacts, and GitHub REST API payloads) into typed, redacted data, and then into a deterministic `ReelFeedManifest` that the web studio renders as 9:16 vertical reels.

The engine has five parts:

1. A Secret_Redactor (`redactSecrets`) that masks Secrets with the Redaction_Mask `[REDACTED]` and fails closed.
2. A Diff_Parser, Noise_Filter, Window_Builder, and Hunk_Scorer that turn diffs into ranked, readable code windows.
3. A Kiro_Artifact_Parser that reads specs, steering, hooks, and agents from an in-memory File_Map.
4. A Repo_URL_Parser and GitHub_Mapper that validate Public_Repo_URLs and map GitHub REST API payloads into the same internal structures, without performing network requests.
5. A Reel_Feed_Builder (`buildReelFeed`) and Reel_Feed_Validator that produce and validate ReelFeedManifest JSON, including Storyboard_JSON files written by the Narrator.

All code is pure TypeScript inside `packages/core-parser`, has zero browser or UI framework dependencies, follows the steering files in `.kiro/steering/`, and keeps every Source_File at 250 lines or fewer.

Out of scope:

- Performing network requests. The web studio owns `fetch`; the Core_Parser only builds request paths and maps responses.
- Reading the local file system or running git. Callers pass text and File_Maps in memory.
- Reel rendering, Shiki tokenization, `@remotion/player` mounting, and authoring the Narrator agent file `.kiro/agents/reel-director.md`.

### Decisions recorded for review

These choices resolve open questions in the feature request. Each one is pinned in the acceptance criteria and can be changed during review.

- D1: `.env.example` is not a Noisy_File, matching the root `.gitignore` (`.env*` with `!.env.example`). Its values are still masked, because `.env.example` is an Env_File.
- D2: `.env` path matching is case-insensitive. All other Noisy_File rules are case-sensitive, matching git path semantics.
- D3: A Public_Repo_URL with extra path segments (for example `/tree/main`) is accepted. Owner and repo come from the first two segments, and the remaining segments are returned as `extraPath`. Query strings and fragments are ignored.
- D4: `http://` URLs, URLs without a scheme, URLs with credentials, and URLs with an explicit port are rejected.
- D5: Hunks shorter than Min_Window_Lines are rendered as-is, without padding or merging, and are flagged as below minimum.
- D6: The Core_Parser keeps zero runtime dependencies. Front-matter parsing (a YAML subset), schema validation, base64 decoding, and UTF-8 decoding are hand-written.
- D7: Diff content is redacted after parsing and before window building, so that redaction can use each file's path and hunk line kinds. `.kiro/` file content is redacted before parsing.

## Glossary

- **Core_Parser**: The workspace package `@kiro-shorts/core-parser` at `packages/core-parser`.
- **Public_API**: The set of named exports of `packages/core-parser/src/index.ts`.
- **Source_File**: Any `.ts` or `.tsx` file under a workspace package's `src/` directory.
- **Code_Unit_Order**: Ascending lexicographic order of strings by UTF-16 code units, as produced by the `<` operator on strings; independent of locale.
- **Normalized_Path**: A file path after replacing every `\` with `/`, removing every leading `./`, and collapsing consecutive `/` characters into one.
- **Basename**: The last `/`-separated segment of a Normalized_Path.
- **Secret**: A sensitive value in diff or artifact content: an API key, an access token, a bearer token, an `.env` file value, a password embedded in a connection string, or private key material such as a PEM-encoded private key block.
- **Redaction_Mask**: The fixed string `[REDACTED]`.
- **Secret_Redactor**: The Core_Parser function `redactSecrets(text, options?)`, where `options.path` is an optional file path.
- **Redaction_Result**: The return value of the Secret_Redactor: either `{ ok: true, text }` with the redacted text, or `{ ok: false, reason }` with a failure reason code.
- **Content_Segment**: The unit of content that fail-closed redaction includes or excludes as a whole. A Content_Segment is exactly one of: one File_Diff, one Kiro_File, or one commit message.
- **Exclusion_Record**: A structured record `{ segmentKind, path, reason }` that describes an excluded Content_Segment. `segmentKind` is `file-diff`, `kiro-file`, or `commit-message`; `path` is the Normalized_Path or the commit SHA.
- **Env_File**: A file whose Basename, compared case-insensitively, equals `.env` or starts with `.env.`.
- **Env_Assignment**: A line consisting of optional leading spaces or tabs, an optional `export` keyword followed by one or more spaces or tabs, a `NAME` matching `[A-Za-z_][A-Za-z0-9_]*`, optional spaces or tabs, the character `=`, and the remainder of the line as the value.
- **Sensitive_Name**: An Env_Assignment `NAME` that, compared case-insensitively, contains one of `KEY`, `SECRET`, `TOKEN`, `PASSWORD`, `PASSWD`, `PWD`, `CREDENTIAL`, `AUTH`, or `PRIVATE`.
- **Connection_String_Password**: In a substring of the form `scheme://user:password@`, the `password` part, where `scheme` matches `[A-Za-z][A-Za-z0-9+.-]*`, `user` matches `[^\s/:@]+`, and `password` matches `[^\s/@]+`.
- **PEM_Begin_Marker**: The text `-----BEGIN `, an optional label matching `[A-Z0-9 ]*`, and `PRIVATE KEY-----`.
- **PEM_End_Marker**: The text `-----END `, an optional label matching `[A-Z0-9 ]*`, and `PRIVATE KEY-----`.
- **PEM_Block**: The text range from the first character of a PEM_Begin_Marker through the last character of the first PEM_End_Marker that follows it.
- **Unterminated_PEM_Block**: A PEM_Begin_Marker with no PEM_End_Marker after it in the same text.
- **Bearer_Credential**: The case-insensitive word `bearer` (not preceded by a character in `[A-Za-z0-9_]`), followed by one or more spaces or tabs, followed by a token of characters from `[A-Za-z0-9\-._~+/]` with optional trailing `=` characters.
- **Authorization_Line**: A line that contains the case-insensitive text `authorization` before a Bearer_Credential.
- **Token_Pattern**: One of the following provider token shapes. Each shape starts at the beginning of the text or after a character outside `[A-Za-z0-9_]`, and is maximal (extends over every following character of its character class):
  - `sk-` followed by 20 or more characters from `[A-Za-z0-9_-]`;
  - `ghp_` followed by 20 or more characters from `[A-Za-z0-9]`;
  - `github_pat_` followed by 22 or more characters from `[A-Za-z0-9_]`;
  - `AKIA` followed by exactly 16 characters from `[A-Z0-9]`, not followed by a character from `[A-Z0-9]`;
  - `AIza` followed by exactly 35 characters from `[A-Za-z0-9_-]`, not followed by a character from `[A-Za-z0-9_-]`;
  - `xoxb-` followed by 10 or more characters from `[A-Za-z0-9-]`.
- **Raw_Diff_Text**: A string containing a unified git diff (`git diff` output) or `git log -p` output, with LF or CRLF line endings.
- **Diff_Parser**: The Core_Parser functions `parseUnifiedDiff` and `parseGitLog`.
- **Diff_Printer**: The Core_Parser function `printUnifiedDiff`, which formats File_Diff values as unified diff text.
- **Parsed_Commit**: A commit record with `sha`, `parentShas`, `authorName`, `authorEmail`, `authorDate` (the raw date string as given), `message`, and a list of File_Diffs.
- **File_Diff**: The parsed changes to one file: `oldPath`, `newPath`, `status` (`added`, `deleted`, `modified`, or `renamed`), `isBinary`, `patchUnavailable`, and a list of Hunks.
- **Hunk**: One `@@ -oldStart,oldCount +newStart,newCount @@ heading` block: its header numbers, its optional heading text, and an ordered list of Hunk_Lines.
- **Hunk_Line**: One line of a Hunk with a `kind` (`context`, `add`, or `delete`) and its text without the leading prefix character.
- **Old_Side**: The ordered `context` and `delete` Hunk_Lines of a Hunk.
- **New_Side**: The ordered `context` and `add` Hunk_Lines of a Hunk.
- **Changed_Line**: A Hunk_Line whose kind is `add` or `delete`.
- **Parse_Issue**: A structured, non-thrown error or warning `{ code, message, path?, line? }`, where `line` is a 1-based line number in the input text.
- **Noise_Filter**: The Core_Parser function `isNoisyPath`, which classifies Normalized_Paths.
- **Noisy_File**: A file that the Noise_Filter classifies as noise and that is excluded from reels.
- **Window_Builder**: The Core_Parser component that turns a redacted Hunk into a Code_Window.
- **Code_Window**: The pair `codeBefore` and `codeAfter` (arrays of line strings) for one Hunk, plus `startLineBefore`, `startLineAfter`, `truncated`, and `belowMinimum` flags.
- **Min_Window_Lines**: The constant 12.
- **Max_Window_Lines**: The constant 28.
- **Hunk_Scorer**: The Core_Parser component that assigns a Hunk_Category and an integer score to each windowed Hunk and ranks Hunks.
- **Hunk_Category**: One of `bugfix`, `logic`, `refactor`, `test`, `other`, `config`, `docs`, or `style`.
- **Code_File**: A file whose Basename ends with one of `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.py`, `.go`, `.rs`, `.java`, `.kt`, `.cs`, `.rb`, `.php`, `.swift`, `.c`, `.cc`, `.cpp`, `.h`, or `.hpp`.
- **Kiro_File**: One entry `{ path, content }` of a File_Map.
- **File_Map**: An array of Kiro_Files supplied in memory by the caller, from a local repository or from a fetched GitHub tree.
- **Kiro_Artifact_Parser**: The Core_Parser function `parseKiroArtifacts`, which parses a File_Map into a Kiro_Artifact_Set.
- **Kiro_Artifact_Set**: The parsed specs, steering files, hook files, and agent files of a File_Map, plus Parse_Issues and Exclusion_Records.
- **Front_Matter**: A block at the start of a Markdown file whose first line is exactly `---` and that ends at the next line that is exactly `---`.
- **Front_Matter_Parser**: The Core_Parser function `parseFrontMatter`, which parses the YAML subset defined in Requirement 13.
- **Front_Matter_Printer**: The Core_Parser function `printFrontMatter`, which formats a Front_Matter record as a Front_Matter block.
- **Public_Repo_URL**: An HTTPS URL of a public GitHub repository that a user pastes into the web studio as an input source.
- **Repo_URL_Parser**: The Core_Parser function `parsePublicRepoUrl`.
- **GitHub_Mapper**: The Core_Parser functions that build GitHub REST API request paths and map GitHub REST API response payloads into Parsed_Commits and File_Maps.
- **Redaction_Pipeline**: The Core_Parser functions `redactCommits` and `redactKiroFiles`, which apply the Secret_Redactor to parsed input and return Redacted_Commits, redacted Kiro_Files, and Exclusion_Records.
- **Redacted_Commit**: A Parsed_Commit produced by the Redaction_Pipeline, marked with a TypeScript brand type that only the Redaction_Pipeline creates.
- **Reel_Kind**: One of `commit-magic-move`, `bugfix-story`, `spec-to-code`, `steering-brain`, or `hook-xray`.
- **Reel_Feed_Builder**: The Core_Parser function `buildReelFeed`.
- **ReelFeedManifest**: The typed JSON document that lists reels, their scenes, and composition settings for the web studio.
- **Reel_Feed_Serializer**: The Core_Parser function `serializeReelFeed`, which formats a ReelFeedManifest as JSON text.
- **Reel_Feed_Validator**: The Core_Parser functions `validateReelFeed` (for an unknown value) and `parseReelFeedJson` (for JSON text).
- **Validation_Error**: A structured error `{ path, code, message }`, where `path` is a JSON Pointer (RFC 6901) to the offending value.
- **Deterministic_Mode**: The default zero-LLM operating mode in which identical inputs produce identical reel output.
- **Narrator**: The optional, opt-in feature in which the user invokes the Kiro custom subagent `.kiro/agents/reel-director.md` inside the user's Kiro session to read redacted content and write a Storyboard_JSON file.
- **Storyboard_JSON**: A local JSON file written by the Narrator that describes reel scenes and narration text, and that uses the ReelFeedManifest schema.
- **Composition_Defaults**: Width 1080, height 1920, and 30 frames per second, as defined in `.kiro/steering/reel-rendering.md`.

## Requirements

### Requirement 1: Package Boundaries and Public API

**User Story:** As a kiro-shorts contributor, I want the parsing engine to live in a pure, dependency-free package with one public entry, so that the web studio and a future CLI share identical, testable behavior.

#### Acceptance Criteria

1. THE Public_API SHALL export `redactSecrets`, `redactCommits`, `redactKiroFiles`, `parseUnifiedDiff`, `parseGitLog`, `printUnifiedDiff`, `isNoisyPath`, `normalizePath`, `buildCodeWindow`, `scoreHunks`, `parseKiroArtifacts`, `parseFrontMatter`, `printFrontMatter`, `parsePublicRepoUrl`, the GitHub_Mapper functions, `buildReelFeed`, `serializeReelFeed`, `validateReelFeed`, `parseReelFeedJson`, and the TypeScript types of their inputs and outputs as named exports.
2. THE Public_API SHALL continue to export `clampFrame` and `CORE_PARSER_NAME` with their current signatures and behavior.
3. THE Core_Parser `package.json` SHALL declare zero runtime `dependencies`.
4. THE Core_Parser Source_Files SHALL contain zero uses of the global APIs `fetch`, `XMLHttpRequest`, `window`, `document`, `localStorage`, `new Date`, `Date.now`, `performance.now`, `Math.random`, `crypto`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `Intl`, and `localeCompare`, and zero imports of `react`, `react-dom`, `vite`, or any `node:` module.
5. THE Core_Parser SHALL contain only Source_Files of 250 lines or fewer.
6. WHEN a Public_API function is called twice with deeply equal inputs, THE Core_Parser SHALL return deeply equal outputs.
7. WHEN a Public_API function receives malformed input, THE Core_Parser SHALL return a structured result containing Parse_Issues, Validation_Errors, or a failure reason code, and SHALL complete without throwing an exception.
8. WHERE the Core_Parser sorts strings, THE Core_Parser SHALL use Code_Unit_Order.

### Requirement 2: Path Normalization

**User Story:** As a kiro-shorts contributor, I want one path normalization rule, so that Windows paths, git paths, and GitHub tree paths match the same filters and artifact patterns.

#### Acceptance Criteria

1. WHEN `normalizePath` receives a path, THE Core_Parser SHALL return the Normalized_Path of that path.
2. FOR ALL paths, applying `normalizePath` to an already Normalized_Path SHALL return the same string (idempotence).
3. THE Diff_Parser, Noise_Filter, Kiro_Artifact_Parser, and GitHub_Mapper SHALL apply `normalizePath` to every file path before matching or storing the path.

### Requirement 3: Env Value Redaction

**User Story:** As a developer sharing reels, I want `.env` values masked while variable names stay visible, so that viewers see which settings exist without seeing their values.

#### Acceptance Criteria

1. WHEN the Secret_Redactor receives text with an `options.path` that is an Env_File, THE Secret_Redactor SHALL replace the value of every Env_Assignment line with the Redaction_Mask and keep the text before and including the `=` unchanged (`API_KEY=abc123` becomes `API_KEY=[REDACTED]`).
2. WHEN the Secret_Redactor receives an Env_Assignment line whose `NAME` is a Sensitive_Name, THE Secret_Redactor SHALL replace the value with the Redaction_Mask regardless of `options.path`.
3. WHEN an Env_Assignment value is empty or consists only of spaces and tabs, THE Secret_Redactor SHALL leave the line unchanged.
4. WHEN an Env_Assignment value is quoted or contains an inline `#` comment, THE Secret_Redactor SHALL replace the entire value, including quotes and the comment, with a single Redaction_Mask.
5. WHEN an Env_File line is empty or starts with optional whitespace followed by `#`, THE Secret_Redactor SHALL leave the line unchanged.

### Requirement 4: Connection String, Bearer, and Token Redaction

**User Story:** As a developer sharing reels, I want passwords, bearer tokens, and provider API tokens masked anywhere in content, so that no credential appears in a reel.

#### Acceptance Criteria

1. WHEN the Secret_Redactor receives text containing a Connection_String_Password, THE Secret_Redactor SHALL replace only the Connection_String_Password with the Redaction_Mask and keep the scheme, user, host, port, and path unchanged (`postgres://app:hunter2@db:5432/app` becomes `postgres://app:[REDACTED]@db:5432/app`).
2. WHEN the Secret_Redactor receives text containing a Bearer_Credential whose token is 16 or more characters long, THE Secret_Redactor SHALL replace the token with the Redaction_Mask and keep the word `Bearer` with its original casing and the following whitespace unchanged.
3. WHEN the Secret_Redactor receives an Authorization_Line containing a Bearer_Credential, THE Secret_Redactor SHALL replace the token with the Redaction_Mask regardless of token length.
4. WHEN the Secret_Redactor receives text containing a Token_Pattern match, THE Secret_Redactor SHALL replace the entire match, including the provider prefix, with the Redaction_Mask.
5. THE Secret_Redactor SHALL use the identical Redaction_Mask for every Secret category, independent of the length or category of the replaced value.

### Requirement 5: PEM Private Key Redaction and Fail-Closed Behavior

**User Story:** As a developer sharing reels, I want private key blocks removed completely and content with broken key blocks dropped, so that partial key material never reaches a reel.

#### Acceptance Criteria

1. WHEN the Secret_Redactor receives text containing a PEM_Block, THE Secret_Redactor SHALL replace the whole PEM_Block, including the PEM_Begin_Marker and the PEM_End_Marker, with a single Redaction_Mask and keep the text before the PEM_Begin_Marker and after the PEM_End_Marker on the same lines unchanged.
2. IF the text contains an Unterminated_PEM_Block, THEN THE Secret_Redactor SHALL return `{ ok: false, reason: "unterminated-pem-block" }` and SHALL include no part of the text in the Redaction_Result.
3. WHEN the text contains `-----BEGIN PUBLIC KEY-----` or `-----BEGIN CERTIFICATE-----` blocks, THE Secret_Redactor SHALL leave those blocks unchanged.
4. THE Secret_Redactor SHALL apply rules in this order: PEM_Block, Connection_String_Password, Env_Assignment, Bearer_Credential, Token_Pattern.

### Requirement 6: Redaction Correctness Properties

**User Story:** As a maintainer, I want redaction backed by property-based tests, so that new patterns and refactors cannot silently leak secrets.

#### Acceptance Criteria

1. FOR ALL texts and paths for which the Secret_Redactor succeeds, applying the Secret_Redactor to its own output with the same path SHALL return the identical text (idempotence).
2. FOR ALL generated texts that embed generated Secrets of every category from Requirements 3, 4, and 5, separated from benign filler by whitespace or newlines, the Secret_Redactor output SHALL contain zero occurrences of any generated Secret value.
3. FOR ALL texts that contain no Env_Assignment with a Sensitive_Name, no Connection_String_Password, no PEM_Begin_Marker, no Bearer_Credential, and no Token_Pattern match, THE Secret_Redactor SHALL return the input text unchanged when `options.path` is absent or is not an Env_File.
4. FOR ALL texts without a PEM_Block for which the Secret_Redactor succeeds, THE Secret_Redactor output SHALL contain the same number of lines as the input.
5. THE Redaction_Mask SHALL match none of the Secret rules in Requirements 3, 4, and 5, other than as the already-masked value of an Env_Assignment or Connection_String_Password.

### Requirement 7: Unified Diff Parsing

**User Story:** As a developer, I want plain unified diffs parsed into typed file and hunk records, so that reels can animate exactly what changed.

#### Acceptance Criteria

1. WHEN the Diff_Parser receives Raw_Diff_Text, THE Diff_Parser SHALL convert every CRLF sequence to LF before parsing.
2. WHEN `parseUnifiedDiff` receives Raw_Diff_Text, THE Diff_Parser SHALL return one File_Diff per `diff --git` section in input order.
3. WHEN a `diff --git` section has the line `--- /dev/null`, THE Diff_Parser SHALL set the File_Diff `status` to `added`.
4. WHEN a `diff --git` section has the line `+++ /dev/null`, THE Diff_Parser SHALL set the File_Diff `status` to `deleted`.
5. WHEN a `diff --git` section has `rename from` and `rename to` lines, THE Diff_Parser SHALL set `status` to `renamed`, `oldPath` to the `rename from` path, and `newPath` to the `rename to` path.
6. WHEN a `diff --git` section contains a `Binary files ... differ` line or a `GIT binary patch` line, THE Diff_Parser SHALL set `isBinary` to true and return zero Hunks for that File_Diff.
7. WHEN a file path is a C-style quoted string, THE Diff_Parser SHALL decode the escapes `\\`, `\"`, `\t`, `\n`, and octal `\NNN` byte sequences interpreted as UTF-8.
8. WHEN a Hunk header omits `oldCount` or `newCount`, THE Diff_Parser SHALL use the count 1.
9. WHEN a Hunk contains a `\ No newline at end of file` marker, THE Diff_Parser SHALL record the marker on the preceding Hunk_Line and SHALL exclude the marker from the Hunk_Lines.
10. IF a Hunk header is malformed, or the number of Old_Side or New_Side lines differs from the header counts, THEN THE Diff_Parser SHALL exclude that File_Diff and return a Parse_Issue with code `malformed-hunk` and the 1-based input line number.
11. WHEN Raw_Diff_Text contains no `diff --git` section, THE Diff_Parser SHALL return zero File_Diffs and zero Parse_Issues.

### Requirement 8: Git Log Patch Parsing

**User Story:** As a developer, I want `git log -p` output split into commits with their diffs, so that a range of commits becomes a sequence of reels.

#### Acceptance Criteria

1. WHEN `parseGitLog` receives Raw_Diff_Text, THE Diff_Parser SHALL return one Parsed_Commit per line matching `commit <40 hexadecimal characters>` (optionally followed by a decoration in parentheses), in input order.
2. WHEN a commit block contains `Author: <name> <<email>>`, `Date: <value>`, and `Merge: <shas>` lines, THE Diff_Parser SHALL store the author name, author email, the raw date string with surrounding whitespace trimmed, and the parent SHA prefixes.
3. WHEN a commit block contains message lines indented by four spaces, THE Diff_Parser SHALL store the message with the four-space indentation removed from each line and with leading and trailing blank lines removed.
4. WHEN a commit block contains `diff --git` sections, THE Diff_Parser SHALL parse those sections with the rules of Requirement 7 and attach the resulting File_Diffs to that Parsed_Commit.
5. IF a commit header line is followed by no `Author:` line before the next commit header, THEN THE Diff_Parser SHALL still return the Parsed_Commit with empty author fields and a Parse_Issue with code `missing-author`.
6. THE Diff_Parser SHALL store the commit date as the original string and SHALL perform no date parsing or time zone conversion.

### Requirement 9: Diff Printing and Round Trip

**User Story:** As a maintainer, I want a diff printer paired with the parser, so that round-trip tests catch parser bugs.

#### Acceptance Criteria

1. WHEN the Diff_Printer receives a list of File_Diffs, THE Diff_Printer SHALL return unified diff text with LF line endings that contains a `diff --git` header, `---` and `+++` lines, and every Hunk header and Hunk_Line for each File_Diff.
2. FOR ALL valid File_Diff lists, parsing the Diff_Printer output with `parseUnifiedDiff` SHALL produce File_Diffs deeply equal to the original list (round-trip property).
3. FOR ALL Raw_Diff_Text accepted by `parseUnifiedDiff` without Parse_Issues, parsing, printing, and parsing again SHALL produce File_Diffs deeply equal to the first parse result.

### Requirement 10: Noisy File Filtering

**User Story:** As a developer, I want lockfiles, build output, minified bundles, and secret env files skipped, so that reels show meaningful code.

#### Acceptance Criteria

1. WHEN the Noise_Filter receives a path whose Basename equals `pnpm-lock.yaml` or `package-lock.json`, THE Noise_Filter SHALL classify the path as a Noisy_File at any directory depth.
2. WHEN the Noise_Filter receives a path with a directory segment (any segment except the Basename) exactly equal to `dist`, THE Noise_Filter SHALL classify the path as a Noisy_File at any depth (`dist/a.js` and `packages/x/dist/a.js` are Noisy_Files; `distribution/a.js` and `my-dist/a.js` are not).
3. WHEN the Noise_Filter receives a path whose Basename ends with `.min.js`, THE Noise_Filter SHALL classify the path as a Noisy_File.
4. WHEN the Noise_Filter receives a path whose Basename starts with `.env` compared case-insensitively, THE Noise_Filter SHALL classify the path as a Noisy_File, except when the Basename equals `.env.example` compared case-insensitively.
5. WHEN a path matches none of the rules in criteria 1 to 4, THE Noise_Filter SHALL classify the path as not noisy.
6. WHEN a File_Diff has an `oldPath` or a `newPath` that is a Noisy_File, THE Core_Parser SHALL exclude the File_Diff from Code_Window building and scoring.
7. THE Noise_Filter SHALL apply `normalizePath` before matching, so that `packages\x\dist\a.js` and `./dist/a.js` are Noisy_Files.

### Requirement 11: Code Window Reconstruction

**User Story:** As a viewer, I want each hunk shown as a short before/after code window, so that code stays readable on a 9:16 screen.

#### Acceptance Criteria

1. WHEN the Window_Builder receives a Hunk whose Old_Side and New_Side each have Max_Window_Lines or fewer lines, THE Window_Builder SHALL set `codeBefore` to all Old_Side line texts and `codeAfter` to all New_Side line texts in order, and set `truncated` to false.
2. WHEN the Window_Builder receives a Hunk whose Old_Side or New_Side has more than Max_Window_Lines lines, THE Window_Builder SHALL select one contiguous range of Hunk_Lines that contains the first Changed_Line of the Hunk and that yields at most Max_Window_Lines lines on each side, and SHALL derive `codeBefore` and `codeAfter` from that range.
3. WHEN the Window_Builder selects a range under criterion 2, THE Window_Builder SHALL start the range at the first Changed_Line, extend the range forward one Hunk_Line at a time toward the last Changed_Line while both sides fit within Max_Window_Lines, and then alternately add one preceding and one following Hunk_Line, stopping when neither addition fits.
4. WHEN the selected range excludes at least one Changed_Line of the Hunk, THE Window_Builder SHALL set `truncated` to true.
5. WHEN both the Old_Side and the New_Side of a Hunk have fewer than Min_Window_Lines lines, THE Window_Builder SHALL return the full sides without padding lines and SHALL set `belowMinimum` to true.
6. THE Window_Builder SHALL set `startLineBefore` and `startLineAfter` to the 1-based original line numbers of the first line in `codeBefore` and `codeAfter`.
7. THE Window_Builder SHALL keep line text verbatim, including leading whitespace, tabs, and trailing whitespace.
8. FOR ALL Hunks, the Code_Window SHALL satisfy: `codeBefore` and `codeAfter` each have at most Max_Window_Lines lines, `codeBefore` is a contiguous subsequence of the Old_Side texts, and `codeAfter` is a contiguous subsequence of the New_Side texts (window invariant).

### Requirement 12: Hunk Scoring and Ranking

**User Story:** As a viewer, I want logic, refactor, and bugfix changes shown first, so that reels open with the most meaningful work.

#### Acceptance Criteria

1. WHEN every Changed_Line in a Hunk pairs with a Changed_Line of the opposite kind whose text is equal after removing all whitespace, THE Hunk_Scorer SHALL assign the category `style`.
2. WHEN a Hunk is not `style` and its file path has a segment equal to `test`, `tests`, or `__tests__`, or its Basename contains `.test.` or `.spec.`, THE Hunk_Scorer SHALL assign the category `test`.
3. WHEN a Hunk is not `style` or `test`, belongs to a Code_File, and its commit message first line matches the case-insensitive whole words `fix`, `fixes`, `fixed`, `bug`, `bugfix`, or `hotfix`, THE Hunk_Scorer SHALL assign the category `bugfix`.
4. WHEN a Hunk is not `style`, `test`, or `bugfix`, belongs to a Code_File, and its commit message first line matches the case-insensitive whole words `refactor`, `rename`, `extract`, or `cleanup`, THE Hunk_Scorer SHALL assign the category `refactor`.
5. WHEN a Hunk is not `style`, `test`, `bugfix`, or `refactor`, belongs to a Code_File, and a Changed_Line contains one of the whole-word tokens `if`, `else`, `for`, `while`, `switch`, `case`, `return`, `function`, `class`, `throw`, `try`, `catch`, `async`, `await`, `def`, or `fn`, or the token `=>`, THE Hunk_Scorer SHALL assign the category `logic`.
6. WHEN a Hunk is not a Code_File Hunk and has no earlier category, THE Hunk_Scorer SHALL assign `docs` for Basenames ending with `.md`, `.mdx`, `.txt`, or `.rst`, and `config` for Basenames ending with `.json`, `.yaml`, `.yml`, `.toml`, or `.ini`.
7. WHEN a Hunk matches none of criteria 1 to 6, THE Hunk_Scorer SHALL assign the category `other`.
8. THE Hunk_Scorer SHALL compute the score as the category weight plus the smaller of the Hunk's Changed_Line count and 9, with category weights `bugfix` 90, `logic` 80, `refactor` 70, `test` 50, `other` 40, `config` 30, `docs` 20, and `style` 0.
9. THE Hunk_Scorer SHALL rank Hunks by score descending, then by commit input index ascending, then by File_Diff `newPath` in Code_Unit_Order, then by Hunk index ascending.
10. FOR ALL Hunk lists, the ranking SHALL be a permutation of the input list, and ranking a ranked list again SHALL return the same order (idempotence).

### Requirement 13: Front-Matter Parsing and Printing

**User Story:** As a Kiro user, I want steering and agent front-matter parsed without a YAML dependency, so that inclusion modes and agent metadata appear in reels.

#### Acceptance Criteria

1. WHEN the Front_Matter_Parser receives Markdown text whose first line, after removing an optional UTF-8 byte order mark, is exactly `---`, THE Front_Matter_Parser SHALL parse lines up to the next line that is exactly `---` as Front_Matter and return the remaining text as the body.
2. THE Front_Matter_Parser SHALL accept `key: value` lines where `key` matches `[A-Za-z_][A-Za-z0-9_-]*` and `value` is a plain scalar, a single-quoted or double-quoted string, `true`, `false`, or a flow sequence `[a, "b", 'c']` of scalars; and SHALL skip blank lines and lines starting with `#`.
3. WHEN Markdown text does not start with a `---` line, THE Front_Matter_Parser SHALL return an empty Front_Matter record and the full text as the body.
4. IF Front_Matter has no closing `---` line, a malformed line, or a duplicate key, THEN THE Front_Matter_Parser SHALL return a Parse_Issue with code `invalid-front-matter` and the 1-based line number.
5. WHEN the Front_Matter_Printer receives a Front_Matter record, THE Front_Matter_Printer SHALL return a block that starts and ends with a `---` line and contains one `key: value` line per entry in insertion order.
6. FOR ALL valid Front_Matter records, parsing the Front_Matter_Printer output SHALL produce a record deeply equal to the original (round-trip property).

### Requirement 14: Spec Artifact Parsing

**User Story:** As a Kiro user, I want my spec requirements, design, and tasks parsed into structured data, so that a spec-to-code reel can show the path from requirement to code.

#### Acceptance Criteria

1. WHEN the Kiro_Artifact_Parser receives a File_Map, THE Kiro_Artifact_Parser SHALL group Kiro_Files with Normalized_Paths `.kiro/specs/<name>/requirements.md`, `.kiro/specs/<name>/design.md`, and `.kiro/specs/<name>/tasks.md` into one spec record per `<name>`, sorted by `<name>` in Code_Unit_Order.
2. WHEN a requirements file is parsed, THE Kiro_Artifact_Parser SHALL extract each `### Requirement <N>` heading with its optional title after `:`, its `**User Story:**` text, and its numbered acceptance criteria under `#### Acceptance Criteria`, with IDs `<N>.<index>`.
3. WHEN a design file is parsed, THE Kiro_Artifact_Parser SHALL extract the `##` section titles in order and each `### Property <N>: <title>` with its statement and the requirement IDs listed after `**Validates: Requirements`.
4. WHEN a tasks file is parsed, THE Kiro_Artifact_Parser SHALL extract each checkbox item `- [ ]`, `- [x]`, or `- [-]` with its task ID, title, completion state, optional flag (a `*` directly after the checkbox), nesting level (0 or 1), and the requirement IDs listed after `_Requirements:`.
5. WHEN a spec directory lacks one of the three files, THE Kiro_Artifact_Parser SHALL return the spec record with that part absent and without a Parse_Issue.
6. WHEN a spec file contains no recognized structure, THE Kiro_Artifact_Parser SHALL return the corresponding part with empty lists and its title from the first `# ` heading, or an empty title when no heading exists.

### Requirement 15: Steering and Agent Artifact Parsing

**User Story:** As a Kiro user, I want steering files and custom agents summarized, so that a steering-brain reel can show how Kiro is guided in my repo.

#### Acceptance Criteria

1. WHEN the Kiro_Artifact_Parser receives Kiro_Files with Normalized_Paths matching `.kiro/steering/<file>.md` (direct children only), THE Kiro_Artifact_Parser SHALL return one steering record per file with its path, Front_Matter, title, summary, and inclusion mode, sorted by path in Code_Unit_Order.
2. WHEN a steering Front_Matter has an `inclusion` value of `always`, `fileMatch`, `manual`, or `auto`, THE Kiro_Artifact_Parser SHALL use that value as the inclusion mode.
3. WHEN a steering Front_Matter has no `inclusion` key, THE Kiro_Artifact_Parser SHALL use the inclusion mode `always`.
4. IF a steering `inclusion` value is not one of `always`, `fileMatch`, `manual`, or `auto`, THEN THE Kiro_Artifact_Parser SHALL set the inclusion mode to `unknown` and return a Parse_Issue with code `unknown-inclusion`.
5. WHEN the Kiro_Artifact_Parser receives Kiro_Files with Normalized_Paths matching `.kiro/agents/<file>.md` (direct children only), THE Kiro_Artifact_Parser SHALL return one agent record per file with its path, Front_Matter, `name` (the Front_Matter `name` value, or the Basename without `.md` when that value is absent), title, and summary, sorted by path in Code_Unit_Order.
6. THE Kiro_Artifact_Parser SHALL set the title of a steering or agent record to the text of the first `# ` heading in the body, or to the Basename without `.md` when the body has no `# ` heading.
7. THE Kiro_Artifact_Parser SHALL set the summary of a steering or agent record to the first body paragraph that is not a heading, list item, table row, or fenced code block, with internal line breaks joined by single spaces.
8. WHEN a summary paragraph exceeds 280 UTF-16 code units, THE Kiro_Artifact_Parser SHALL truncate the summary to 279 code units without splitting a surrogate pair and append `…`.
9. IF a steering or agent file has an `invalid-front-matter` Parse_Issue, THEN THE Kiro_Artifact_Parser SHALL exclude that file from the Kiro_Artifact_Set and return the Parse_Issue.

### Requirement 16: Hook Artifact Parsing

**User Story:** As a Kiro user, I want hook files parsed into triggers and actions, so that a hook-xray reel can show what automation runs and when.

#### Acceptance Criteria

1. WHEN the Kiro_Artifact_Parser receives Kiro_Files with Normalized_Paths matching `.kiro/hooks/<file>.json` (direct children only), THE Kiro_Artifact_Parser SHALL parse each file as JSON of the shape `{ version, hooks: [{ name, trigger, matcher?, action: { type, command? | prompt? } }] }`.
2. WHEN a hook file parses, THE Kiro_Artifact_Parser SHALL return one hook record per entry with the file path, entry index, name, trigger, matcher, action type, and the command or prompt text, sorted by path in Code_Unit_Order and then by entry index.
3. IF a hook file is not valid JSON or its top-level value lacks a `hooks` array, THEN THE Kiro_Artifact_Parser SHALL exclude the file and return a Parse_Issue with code `invalid-hook-file`.
4. IF a hook entry lacks a string `name`, a string `trigger`, or an `action` with a `type` of `command` or `agent`, THEN THE Kiro_Artifact_Parser SHALL skip that entry and return a Parse_Issue with code `invalid-hook-entry` and the entry index.
5. WHEN a hook entry's `trigger` is not one of `PreToolUse`, `PermissionRequest`, `PostToolUse`, `SessionStart`, `Stop`, `SubagentStop`, `UserPromptSubmit`, `PreTaskExec`, `PostTaskExec`, `PreCompact`, `PostCompact`, `PostFileCreate`, `PostFileSave`, or `PostFileDelete`, THE Kiro_Artifact_Parser SHALL keep the entry with `knownTrigger` set to false.

### Requirement 17: File Map Input Handling

**User Story:** As a developer, I want `.kiro/` parsing to behave the same for local repositories and fetched GitHub trees, so that reels do not depend on the input source.

#### Acceptance Criteria

1. THE Kiro_Artifact_Parser SHALL produce deeply equal Kiro_Artifact_Sets for File_Maps that contain the same Normalized_Paths and contents, independent of the input order of the Kiro_Files.
2. IF two Kiro_Files have the same Normalized_Path, THEN THE Kiro_Artifact_Parser SHALL keep the first Kiro_File in input order and return a Parse_Issue with code `duplicate-path`.
3. WHEN a Kiro_File path matches none of the patterns in Requirements 14, 15, and 16, THE Kiro_Artifact_Parser SHALL ignore the Kiro_File without a Parse_Issue.
4. THE Kiro_Artifact_Parser SHALL convert CRLF sequences in Kiro_File content to LF before parsing.

### Requirement 18: Public GitHub URL Validation

**User Story:** As a studio user, I want pasted GitHub URLs validated with clear errors, so that I know what will be fetched before I start the fetch.

#### Acceptance Criteria

1. WHEN the Repo_URL_Parser receives a string, THE Repo_URL_Parser SHALL trim leading and trailing whitespace before validation.
2. WHEN the trimmed string has the scheme `https` (case-insensitive), the host `github.com` or `www.github.com` (case-insensitive), and a path whose first two segments are a valid owner and repo, THE Repo_URL_Parser SHALL return `{ ok: true, owner, repo, canonicalUrl, extraPath }` with `canonicalUrl` equal to `https://github.com/<owner>/<repo>`.
3. WHEN the repo segment ends with `.git`, THE Repo_URL_Parser SHALL remove the `.git` suffix from `repo` before validating it.
4. WHEN the URL has a trailing `/`, a query string, or a fragment, THE Repo_URL_Parser SHALL ignore them and exclude them from `canonicalUrl`.
5. WHEN the path has non-empty segments after the repo segment, THE Repo_URL_Parser SHALL return those segments joined with `/` and prefixed with `/` as `extraPath` (`https://github.com/a/b/tree/main` yields `extraPath` `/tree/main`).
6. WHEN the path has no non-empty segments after the repo segment, THE Repo_URL_Parser SHALL return an empty string as `extraPath`.
7. THE Repo_URL_Parser SHALL accept an owner of 1 to 39 characters from `[A-Za-z0-9-]` that neither starts nor ends with `-` and contains no `--`, and SHALL accept a repo of 1 to 100 characters from `[A-Za-z0-9._-]` other than `.` and `..`.
8. IF the scheme is missing or is not `https`, THEN THE Repo_URL_Parser SHALL return `{ ok: false, error: { code: "unsupported-scheme", message } }`.
9. IF the host is not `github.com` or `www.github.com`, or the URL has an explicit port, THEN THE Repo_URL_Parser SHALL return the error code `unsupported-host`.
10. IF the URL contains userinfo before the host, THEN THE Repo_URL_Parser SHALL return the error code `credentials-not-allowed`.
11. IF the owner or repo segment is missing, invalid, percent-encoded, or the owner is one of the reserved names `orgs`, `settings`, `marketplace`, `explore`, `topics`, `features`, `login`, `about`, `sponsors`, or `apps`, THEN THE Repo_URL_Parser SHALL return the error code `invalid-repo-path`.
12. IF the input is longer than 2048 characters, THEN THE Repo_URL_Parser SHALL return the error code `too-long`.
13. IF the input violates more than one rule, THEN THE Repo_URL_Parser SHALL return only the first error code in the order `too-long`, `unsupported-scheme`, `credentials-not-allowed`, `unsupported-host`, `invalid-repo-path`.
14. FOR ALL valid owner and repo pairs, parsing the returned `canonicalUrl` SHALL return the same owner and repo with an empty `extraPath` (round-trip property).

### Requirement 19: GitHub Payload Mapping

**User Story:** As a studio user, I want GitHub API responses mapped into the same structures as local git data, so that fetched repositories produce the same kinds of reels without core-parser making network calls.

#### Acceptance Criteria

1. THE GitHub_Mapper SHALL provide functions that return GitHub REST API request paths as strings for listing commits, getting one commit, getting a recursive tree, and getting file contents, with owner, repo, ref, and file path segments percent-encoded.
2. WHEN the GitHub_Mapper receives a single-commit payload (the response of `GET /repos/{owner}/{repo}/commits/{ref}`), THE GitHub_Mapper SHALL return a Parsed_Commit with `sha`, `parentShas`, `commit.author.name`, `commit.author.email`, the raw `commit.author.date` string, `commit.message`, and one File_Diff per `files` entry in payload order.
3. WHEN a `files` entry has a `patch` string, THE GitHub_Mapper SHALL parse the patch with the Hunk rules of Requirement 7 and map `status` values `added`, `removed`, `modified`, `renamed`, `copied`, and `changed` to File_Diff statuses `added`, `deleted`, `modified`, `renamed`, `added`, and `modified`.
4. WHEN a `files` entry has no `patch` string, THE GitHub_Mapper SHALL return the File_Diff with zero Hunks and `patchUnavailable` set to true.
5. WHEN the GitHub_Mapper receives a recursive tree payload, THE GitHub_Mapper SHALL return the Normalized_Paths of `blob` entries that match the Kiro_File patterns of Requirements 14, 15, and 16, sorted in Code_Unit_Order, and SHALL return a Parse_Issue with code `tree-truncated` when the payload `truncated` field is true.
6. WHEN the GitHub_Mapper receives a contents payload with `encoding` equal to `base64`, THE GitHub_Mapper SHALL decode the base64 `content` (ignoring embedded line breaks) as UTF-8 and return a Kiro_File with the payload `path`.
7. IF a contents payload has invalid base64, invalid UTF-8, or an `encoding` other than `base64`, THEN THE GitHub_Mapper SHALL exclude that file and return an Exclusion_Record with reason `invalid-encoding`.
8. IF a payload is not an object or lacks a required field, THEN THE GitHub_Mapper SHALL return a Parse_Issue with code `invalid-github-payload` and the JSON Pointer of the missing field, and SHALL complete without throwing an exception.

### Requirement 20: Redaction Pipeline

**User Story:** As a developer sharing reels, I want redaction applied to every input source before any content reaches a storyboard, so that local, GitHub, and `.kiro/` content get the same protection.

#### Acceptance Criteria

1. WHEN `redactKiroFiles` receives a File_Map, THE Redaction_Pipeline SHALL apply the Secret_Redactor to each Kiro_File's full content with the Kiro_File path before the Kiro_Artifact_Parser parses it.
2. WHEN `redactCommits` receives Parsed_Commits, THE Redaction_Pipeline SHALL exclude Noisy_Files and then apply the Secret_Redactor to each commit message, each Hunk heading, and the Old_Side text and New_Side text of each Hunk, using the File_Diff `newPath` (or `oldPath` for deleted files).
3. WHEN a PEM_Block lies entirely within Hunk_Lines of a single kind, THE Redaction_Pipeline SHALL replace those Hunk_Lines with one Hunk_Line of that kind containing the redacted text.
4. IF a PEM_Block spans Hunk_Lines of different kinds, THEN THE Redaction_Pipeline SHALL exclude the File_Diff and return an Exclusion_Record with reason `pem-block-spans-line-kinds`.
5. IF the Secret_Redactor fails for any text of a Content_Segment, THEN THE Redaction_Pipeline SHALL exclude the entire Content_Segment and return an Exclusion_Record with the Secret_Redactor failure reason.
6. IF a commit message is excluded, THEN THE Redaction_Pipeline SHALL replace the commit message with an empty string and keep the commit's File_Diffs that were redacted successfully.
7. THE Redaction_Pipeline SHALL return Exclusion_Records sorted by commit input index, then by path in Code_Unit_Order.
8. THE Reel_Feed_Builder SHALL accept only Redacted_Commits and redacted Kiro_Artifact_Sets, enforced by TypeScript brand types that only the Redaction_Pipeline produces.
9. FOR ALL Parsed_Commits and File_Maps containing generated Secrets, the serialized ReelFeedManifest SHALL contain zero occurrences of any generated Secret value (end-to-end no-leak property).

### Requirement 21: Deterministic Reel Feed Building

**User Story:** As a studio user, I want a reel feed built from my commits and `.kiro/` artifacts with zero LLM calls, so that the same input always produces the same reels.

#### Acceptance Criteria

1. WHEN the Reel_Feed_Builder receives Redacted_Commits and a redacted Kiro_Artifact_Set, THE Reel_Feed_Builder SHALL return a ReelFeedManifest with `schemaVersion` 1, `mode` `deterministic`, the generator name `@kiro-shorts/core-parser`, the Composition_Defaults, an input source description, and a list of reels.
2. THE Reel_Feed_Builder SHALL create one `bugfix-story` reel for the top-ranked `bugfix` Hunk of each commit that has a `bugfix` Hunk, with a problem scene containing the commit message first line, a code transition scene from `codeBefore` to `codeAfter`, and a result scene.
3. THE Reel_Feed_Builder SHALL create one `commit-magic-move` reel per ranked Hunk whose category is not `style` and that is not used by a `bugfix-story` reel, up to `options.maxCommitReels` reels (default 10), in Hunk ranking order.
4. THE Reel_Feed_Builder SHALL create one `spec-to-code` reel per spec record that has a requirements or tasks part, with a requirement scene (the first requirement title and at most its first 3 acceptance criteria), a task progress scene (completed task count and total task count), and a code scene for the top-ranked Hunk of the commits linked to that spec when such a Hunk exists.
5. WHEN a commit changes a file under `.kiro/specs/<name>/`, or the commit message contains `<name>` as a case-insensitive whole word, THE Reel_Feed_Builder SHALL link that commit to the spec named `<name>`.
6. WHEN the Kiro_Artifact_Set has at least one steering or agent record, THE Reel_Feed_Builder SHALL create exactly one `steering-brain` reel with one scene per steering record followed by one scene per agent record, each scene containing the title, summary, and (for steering) the inclusion mode and `fileMatchPattern`.
7. WHEN the Kiro_Artifact_Set has at least one hook record, THE Reel_Feed_Builder SHALL create exactly one `hook-xray` reel with one scene per hook record containing the trigger, matcher, action type, and command or prompt text.
8. THE Reel_Feed_Builder SHALL order reels by Reel_Kind in the order `commit-magic-move`, `bugfix-story`, `spec-to-code`, `steering-brain`, `hook-xray`; within `commit-magic-move` and `bugfix-story` by Hunk ranking order; and within `spec-to-code` by spec name in Code_Unit_Order.
9. THE Reel_Feed_Builder SHALL assign each reel an `id` derived only from the Reel_Kind and input data (commit SHA, path, Hunk index, or spec name) and unique within the ReelFeedManifest.
10. THE Reel_Feed_Builder SHALL assign every scene a positive integer `durationInFrames` and set each reel's `durationInFrames` to the sum of its scene durations.
11. THE Reel_Feed_Builder SHALL set each code scene's `language` from a fixed file extension table and use `text` for extensions missing from the table.
12. WHEN the Reel_Feed_Builder receives zero Redacted_Commits and an empty Kiro_Artifact_Set, THE Reel_Feed_Builder SHALL return a ReelFeedManifest with an empty reel list.
13. THE Reel_Feed_Builder SHALL make zero LLM calls and zero network requests.

### Requirement 22: Reel Feed Serialization and Validation

**User Story:** As a studio user, I want manifests and Narrator Storyboard_JSON files validated with precise errors, so that a malformed or unsafe storyboard never reaches the player.

#### Acceptance Criteria

1. WHEN the Reel_Feed_Serializer receives a ReelFeedManifest, THE Reel_Feed_Serializer SHALL return JSON text with object keys in a fixed schema-defined order, two-space indentation, LF line endings, and one trailing newline.
2. FOR ALL ReelFeedManifests produced by the Reel_Feed_Builder, `parseReelFeedJson` applied to the Reel_Feed_Serializer output SHALL return `{ ok: true, manifest }` with a manifest deeply equal to the original (round-trip property).
3. FOR ALL deeply equal ReelFeedManifests, the Reel_Feed_Serializer SHALL return byte-identical text.
4. WHEN the Reel_Feed_Validator receives a value, THE Reel_Feed_Validator SHALL return `{ ok: true, manifest }` for a value that conforms to the ReelFeedManifest schema, or `{ ok: false, errors }` with at least one Validation_Error, and SHALL complete without throwing an exception.
5. THE Reel_Feed_Validator SHALL report all Validation_Errors in depth-first document order, up to a limit of 100 errors.
6. IF `parseReelFeedJson` receives text that is not valid JSON, THEN THE Reel_Feed_Validator SHALL return a single Validation_Error with code `invalid-json` and path `""`.
7. THE Reel_Feed_Validator SHALL reject a manifest with Validation_Error codes for: an unknown `schemaVersion`, an unknown Reel_Kind, a missing required field, a field of the wrong type, a duplicate reel `id`, a `durationInFrames` that is not a positive integer or that differs from the sum of its scene durations, a code step with more than Max_Window_Lines lines, and composition values other than the Composition_Defaults.
8. WHERE a manifest has `mode` equal to `narrated`, THE Reel_Feed_Validator SHALL accept an optional `narration` string of at most 500 characters on each scene.
9. IF a manifest with `mode` equal to `deterministic` contains a `narration` field, THEN THE Reel_Feed_Validator SHALL return a Validation_Error with code `narration-in-deterministic-mode`.
10. IF any string value in a manifest changes when the Secret_Redactor is applied to it, or makes the Secret_Redactor fail, THEN THE Reel_Feed_Validator SHALL return a Validation_Error with code `unredacted-secret` at that value's path and SHALL omit the string value from the error message.
11. FOR ALL generated invalid manifests built by applying one schema violation to a valid manifest, THE Reel_Feed_Validator SHALL return `{ ok: false }` with a Validation_Error whose path points to the violated value.
