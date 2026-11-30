# Implementation Plan: web-studio-feed

## Overview

This plan builds the kiro-shorts studio in `apps/web-studio` in TypeScript (React 19, Vite, Vitest + jsdom), following the file layout in design.md. The work moves in four layers, and each layer builds on the one before:

1. Dependencies, test setup, and theme.
2. Feed loading in `src/feed/`. It calls only `@kiro-shorts/core-parser` Public_API functions.
3. Reel compositions in `src/reels/`.
4. Studio UI in `src/ui/`, then wiring in `App.tsx`.

Every step leaves `pnpm typecheck`, `pnpm test`, and `pnpm build` passing at the workspace root. Tests are lightweight, example-based, and co-located as `*.test.ts` or `*.test.tsx` under `apps/web-studio/src`. This spec has no property-based tests and no `fast-check` (D8). Every Source_File stays at 250 lines or fewer. Grammar loading stays as lazy same-origin chunks (DD4), and `acknowledgeRemotionLicense` stays unset (DD10).

## Tasks

- [x] 1. Set up dependencies, test environment, and theme
  - [x] 1.1 Add the reel rendering dependencies with exact pins
    - Run `pnpm --filter @kiro-shorts/web-studio add --save-exact @remotion/player@4.0.547 remotion@4.0.547 @shikijs/magic-move@4.6.0 shiki@4.6.0`.
    - If `pnpm install` reports "Ignored build scripts", add the package to the root `pnpm.onlyBuiltDependencies` array.
    - Confirm that `apps/web-studio/package.json` has the four entries under `dependencies` with no range characters, and no `fast-check`.
    - Update the `.kiro/steering/tech.md` pinned versions table with the four packages. Replace the "not yet installed" note, and keep the existing `@remotion/player` and `@shikijs/magic-move` phrases that the workspace steering tests check. The file stays at 250 lines or fewer.
    - _Requirements: 1.1, 1.2, 13.7_

  - [x] 1.2 Add the test setup and Vite type references
    - Create `src/vite-env.d.ts` with `/// <reference types="vite/client" />`, so `import.meta.glob`, `?raw`, and CSS imports typecheck.
    - Create `src/test-setup.ts` with these stubs:
      - `window.matchMedia`, returning `matches: false`;
      - `Element.prototype.scrollIntoView`, as a `vi.fn`;
      - a no-op `ResizeObserver` class;
      - a global `fetch` that throws `"unexpected network request"`.
    - Add `test.setupFiles: ["src/test-setup.ts"]` to `vite.config.ts`. Keep `environment: "jsdom"` and the existing `resolve.conditions`.
    - _Requirements: 13.1, 13.4_

  - [x] 1.3 Implement the dark theme tokens and stylesheet
    - Create `src/theme/tokens.ts` with the `THEME` palette and font stacks from the design. The font stacks are system fonts only.
    - Create `src/theme/ThemeStyle.tsx`, which emits `:root { --ks-* }` custom properties from `THEME`.
    - Create `src/theme/studio.css` with layout and component styles that use only `var(--ks-*)`. It includes:
      - `:focus-visible { outline: 3px solid var(--ks-focus); outline-offset: 2px }`;
      - Reel_Card styles `aspect-ratio: 9 / 16; height: 100%; max-width: 100%`;
      - Feed_View `scroll-snap-type: y mandatory`.
    - _Requirements: 2.2, 2.4, 2.5, 11.5_

  - [ ]* 1.4 Write the theme contrast tests
    - Create `src/theme/tokens.test.ts`.
    - Assert that `text` and `textMuted` reach at least 4.5:1 against `bg`, `surface`, and `surfaceRaised`, and that `focus` reaches at least 3:1 against `bg` and `surface`.
    - If a pair falls short, adjust the token value in `tokens.ts`. Keep the ratio checks unchanged.
    - _Requirements: 2.3_

- [x] 2. Implement local feed loading
  - [x] 2.1 Create the feed types, kind labels, and messages
    - Create `src/feed/types.ts` with `FeedSource`, `CurrentFeed`, `LoadError`, and `LoadResult`, exactly as in the design. It imports only types from `@kiro-shorts/core-parser`.
    - Create `src/feed/kind-labels.ts` with `KIND_ORDER`, `KIND_LABELS` (Magic Move, Bugfix, Spec → Code, Steering, Hooks), and `kindCounts(reels)`.
    - Create `src/feed/messages.ts` with the fixed strings from the design's Messages table. It includes:
      - `formatLoadError(error): string[]`. For `invalid-storyboard` this returns the first 5 errors as `<code> at <path>`, with `""` shown as `(root)`, then `…and <n> more errors` when `n > 0`.
      - progress, exclusion summary, empty-filter, render error, and preparing messages.
    - No message interpolates `ValidationError.message`, `ParseIssue.message`, exclusion paths or reasons, or raw URL input.
    - _Requirements: 5.1, 9.3, 9.8, 9.12, 9.13, 9.14, 9.15, 10.3, 10.6, 10.8, 11.2, 11.3_

  - [x] 2.2 Implement the shared pipeline, the demo fixtures, and the demo loader
    - Create `src/feed/pipeline.ts` with `runFeedPipeline(commits, files, sourceDescription)`. It calls `redactCommits`, `redactKiroFiles`, `parseRedactedArtifacts`, then `buildReelFeed`, and merges the exclusions.
    - Create `src/feed/demo/demo-git-log.ts` (`DEMO_GIT_LOG`) and `src/feed/demo/demo-kiro-files.ts` (`DEMO_KIRO_FILES`) with the fictional content described in the design's Demo fixtures section. Authors and emails are fictional and use `example.com`. Secret values are fictional.
    - Create `src/feed/load-demo.ts` with `buildDemoFeed(): CurrentFeed`. It calls `parseGitLog(DEMO_GIT_LOG)`, then `runFeedPipeline(commits, DEMO_KIRO_FILES, "demo")`.
    - If a fixture would pass 250 lines, split it into `demo-git-log-a.ts` and `demo-git-log-b.ts` and concatenate them.
    - _Requirements: 1.3, 3.1, 3.2, 3.3, 3.4, 3.7_

  - [x] 2.3 Write the Demo_Feed unit tests
    - Create `src/feed/load-demo.test.ts`. It asserts:
      - at least two Reels each of `commit-magic-move`, `bugfix-story`, and `spec-to-code`;
      - exactly one Reel each of `steering-brain` and `hook-xray`;
      - at least one Scene of every Scene kind;
      - at least one string that contains the Redaction_Mask;
      - `validateReelFeed` returns `{ ok: true }`;
      - two builds give identical `serializeReelFeed` text;
      - every email in the fixtures uses `@example.com`.
    - Tune the fixture text from 2.2 until these tests pass.
    - _Requirements: 3.3, 3.4, 3.5, 3.6, 3.7, 13.2, 13.6_

  - [x] 2.4 Implement the git log, storyboard, and local file loaders
    - Create `src/feed/load-git-log.ts` with `loadGitLogText(fileName, text): LoadResult`.
      - It calls `parseGitLog`. Zero commits returns the `no-commits` error.
      - Otherwise it calls `runFeedPipeline(commits, [], "git-log:" + fileName)` with source `git-log-file`, and sets `issueCount` from the Parse_Issues.
    - Create `src/feed/load-storyboard.ts` with `loadStoryboardText(text): LoadResult`.
      - It calls `parseReelFeedJson`. `ok: true` returns a feed with source `storyboard-file`.
      - `ok: false` returns the `invalid-storyboard` error.
    - Create `src/feed/file-loader.ts` with:
      - `MAX_FILE_SIZE = 5_242_880`;
      - `isStoryboardFileName(name)`, which compares a `.json` ending case-insensitively;
      - `readLocalFile(file)`. It checks the size before calling `file.text()` and maps a rejection to `file-read-failed`.
    - _Requirements: 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 11.1_

  - [x] 2.5 Write the git log and storyboard loader unit tests
    - Create `src/feed/load-git-log.test.ts`. It covers:
      - a small `git log -p` text, which gives a feed with source description `git-log:<name>`;
      - empty text, which gives `no-commits`;
      - a malformed hunk, which gives `issueCount > 0`.
    - Create `src/feed/load-storyboard.test.ts`. It covers:
      - valid narrated JSON, which gives a `storyboard-file` feed with `mode` `narrated`;
      - malformed JSON and schema errors, which give `invalid-storyboard`;
      - 7 errors, which `formatLoadError` formats as 5 lines plus `…and 2 more errors`.
    - _Requirements: 10.5, 10.6, 10.7, 10.8, 10.9, 13.2_

  - [ ]* 2.6 Write the file loader and messages unit tests
    - Create `src/feed/file-loader.test.ts`. It checks that a file of 5 MiB + 1 byte is rejected without a `text()` call, and that `.JSON` and `.json` are detected as Storyboard_JSON.
    - Create `src/feed/messages.test.ts`. It checks every LoadError text, and that formatted lines exclude `ValidationError.message` text, exclusion paths, and raw URL input.
    - _Requirements: 10.3, 10.4, 11.3_

- [x] 3. Implement the public GitHub fetch
  - [x] 3.1 Implement the repo target parser and the GitHub client
    - Create `src/feed/repo-target.ts`.
      - It declares the `RepoTarget` interface. `repo-fetcher.ts` re-exports it, as the design lists.
      - `toRepoTarget(input)` calls `parsePublicRepoUrl(input.trim())`.
      - The ref is the rest of `extraPath` after `/tree/` when that rest is non-empty. Otherwise the ref is `undefined` (D3).
      - Error codes pass through unchanged.
    - Create `src/feed/github-client.ts` with `GITHUB_API_ORIGIN` and `getJson(path, signal, fetchImpl = fetch)`. This is the only module that calls `fetch`.
      - It asserts that `path` starts with `/repos/`.
      - Each request is `GET` with `credentials: "omit"`, `referrerPolicy: "no-referrer"`, and `Accept: application/vnd.github+json`, and has no `Authorization` header.
      - `rateLimited` is true for 403 or 429 when `X-RateLimit-Remaining` is `0`.
      - A JSON body parse failure maps to the `http` result. An abort maps to `aborted`, and a failure without a response maps to `network`.
    - _Requirements: 9.2, 9.5, 11.4_

  - [x] 3.2 Implement the Repo_Fetcher
    - Create `src/feed/repo-fetcher.ts` with `MAX_FETCH_COMMITS = 10`, `MAX_FETCH_KIRO_FILES = 25`, `RepoPayloads`, `FetchProgress`, `FetchOutcome`, and `fetchRepoPayloads(target, { signal, onProgress, fetchImpl })`.
    - Follow the 7-step algorithm in the design, with requests sent one at a time:
      - the commit list with `per_page=10`;
      - up to 10 single commits;
      - the tree of the newest commit, mapped with `mapTreePayload`;
      - up to 25 contents requests.
    - Map commit list failures in this order: rate limit, 404, network, other HTTP status.
    - A tree rate limit fails the fetch. Any other tree failure counts as one skipped item and leaves zero paths (DD9).
    - After a rate-limited commit or contents response, count the remaining items as skipped and request none of them (DD8).
    - An abort returns `{ ok: false, aborted: true }`.
    - _Requirements: 9.4, 9.8, 9.9, 9.11, 9.12, 9.13, 9.14, 9.15_

  - [x] 3.3 Implement the GitHub feed builder
    - Create `src/feed/load-github.ts` with `buildGithubFeed(target, payloads): CurrentFeed`.
    - It maps each commit with `mapCommitPayload` and each contents body with `mapContentsPayload`. Failures and excluded files add to `skippedCount`.
    - It then calls `runFeedPipeline(commits, files, "github:<owner>/<repo>")` with source `github`, and carries over `issueCount` and `skippedCount`.
    - _Requirements: 9.7, 9.11, 11.1_

  - [x] 3.4 Write the Repo_Fetcher unit tests
    - Create `src/feed/repo-fetcher.test.ts`. A `vi.fn` `fetchImpl` returns canned `Response` objects. The tests cover:
      - request order and paths, and the `per_page` parameter;
      - budget caps: 12 listed commits give 10 fetched, and 30 tree paths give 25;
      - every request goes to `https://api.github.com` as `GET` with `credentials: "omit"`, the Accept header, and no Authorization header;
      - at most 37 calls per fetch;
      - commit list failures: 404, 403 with remaining 0, 429 with remaining 0, network, and 500;
      - a rate-limited tree request;
      - the rate-limit short-circuit;
      - progress callbacks;
      - an abort mid-fetch.
    - _Requirements: 9.4, 9.5, 9.8, 9.9, 9.11, 9.12, 9.13, 9.14, 9.15, 11.4, 13.4_

  - [x] 3.5 Write the GitHub feed builder unit tests
    - Create `src/feed/load-github.test.ts` with mapped commit, tree, and contents payload fixtures.
    - Assert that the feed's source description is `github:owner/repo`, and that a bad commit payload and an excluded contents payload are skipped and counted.
    - _Requirements: 9.7, 9.11, 13.2_

  - [ ]* 3.6 Write the repo target unit tests
    - Create `src/feed/repo-target.test.ts`. It covers `/tree/<ref>`, `/tree/` with an empty rest, other `extraPath` values, whitespace trimming, and pass-through of invalid codes.
    - _Requirements: 9.2, 9.3_

- [x] 4. Checkpoint: feed loading
  - Ensure all tests pass, ask the user if questions arise.
  - Run `pnpm typecheck`, `pnpm test`, and `pnpm build` at the workspace root.

- [x] 5. Implement the reel compositions in `src/reels/`
  - [x] 5.1 Create the reel constants and scene timing
    - Create `src/reels/constants.ts` with these values:
      - `REEL_WIDTH` 1080, `REEL_HEIGHT` 1920, `REEL_FPS` 30;
      - `REEL_PADDING`, `MIN_CODE_FONT_SIZE` 18, `MAX_CODE_FONT_SIZE` 40;
      - `CODE_LINE_HEIGHT` 1.5, `TAB_WIDTH` 4, and `CODE_AREA_HEIGHT`.
    - Create `src/reels/scene-timing.ts` with `sceneSlots(scenes)`, which computes running-sum slots.
    - Keep `src/reels/placeholder.ts` unchanged.
    - _Requirements: 1.6, 7.1, 7.3_

  - [x] 5.2 Implement the non-code Scene_Views and the caption
    - Create `TextScene.tsx`, `RequirementScene.tsx`, `TaskProgressScene.tsx`, `SteeringScene.tsx`, `AgentScene.tsx`, `HookScene.tsx`, and `Caption.tsx` under `src/reels/`. Each takes `SceneViewProps` with `frame` as a prop (DD5) and uses `THEME` inline styles.
      - `TaskProgressScene` renders `<c> / <t> tasks` and a `role="progressbar"` with `aria-valuenow`, `aria-valuemin`, and `aria-valuemax`. When `t === 0`, the fill width is 0.
      - Every Scene_View omits elements for absent fields.
      - Text uses `white-space: pre-wrap; overflow-wrap: anywhere`.
      - The fade-in uses `interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" })`.
    - Create `src/reels/SceneView.tsx`, which dispatches on `scene.kind` and renders `Caption` when `narration` is present. For `code` Scenes, it renders a placeholder until task 5.8.
    - _Requirements: 7.2, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 7.12_

  - [x] 5.3 Write the Scene_View component tests
    - Create `src/reels/SceneView.test.tsx`, which renders with `createRoot` and `act`. For each of `problem`, `result`, `requirement`, `task-progress`, `steering`, `agent`, and `hook`, it asserts that the expected fields render.
    - It also covers:
      - absent optional fields (`fileMatchPattern`, `matcher`, `narration`) are omitted;
      - the narration caption renders;
      - the task progress text and progressbar values match, including `totalTasks` 0.
    - _Requirements: 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 13.3_

  - [x] 5.4 Implement the code layout, frame, and font helpers
    - Create `src/reels/code-layout.ts` with `PositionedSegment` and `layoutTokens(tokens)`.
      - A newline advances the line.
      - A tab segment holds the literal `\t`, with width `TAB_WIDTH - (column % TAB_WIDTH)`.
      - Segment keys use the form `<token key>#<index>`.
    - Create `src/reels/code-frame.ts` with `transitionProgress(frame, durationInFrames)` and `tokenFrameStates(from, to, progress)`.
      - The transition runs over the middle third, with the `D < 3` fallback from the design.
      - Matched segments lerp, leaving segments fade out, and entering segments fade in.
      - The output order is stable.
    - Create `src/reels/code-font.ts` with `codeFontSize(maxColumns, maxLines, gutterColumns)`, clamped to 18–40.
    - None of these modules uses time, randomness, timers, or locale APIs.
    - _Requirements: 7.2, 7.12, 8.1, 8.2, 8.8_

  - [ ]* 5.5 Write the code helper unit tests
    - Create `src/reels/code-layout.test.ts`. It covers tab expansion at different columns, newline handling, and verbatim line reconstruction with leading whitespace, tabs, and `[REDACTED]`.
    - Create `src/reels/code-frame.test.ts`. It checks progress at frames 0, D/3, D/2, 2D/3, and D-1, durations below 3, and segment states at progress 0 and 1.
    - Create `src/reels/code-font.test.ts`. Short code gets the maximum size, and very long lines get the 18 px minimum.
    - _Requirements: 7.12, 8.1, 8.2, 8.8_

  - [x] 5.6 Implement the Highlighter and code preparation
    - Create `src/reels/highlighter.ts` with:
      - `REEL_THEME = "github-dark"`;
      - the 26-id `GRAMMAR_SET`;
      - `resolveGrammar(language)`, which falls back to `text`;
      - a static `LANG_LOADERS` map of `import("shiki/langs/<id>.mjs")` thunks;
      - a memoized `getReelHighlighter()`, built with `createHighlighterCore` from `shiki/core` and `createJavaScriptRegexEngine` from `shiki/engine/javascript`.
    - Grammars load as lazy same-origin chunks (DD4).
    - Create `src/reels/use-highlighter.ts`, which returns `{ status: "loading" | "ready" | "failed"; highlighter? }`. Any rejection maps to `failed`.
    - Create `src/reels/prepare-code.ts` with `PreparedCodeScene`, `PreparedCode`, and `prepareReelCode(reel, highlighter)`.
      - With a highlighter, it uses `codeToKeyedTokens` and `syncTokenKeys` from `@shikijs/magic-move/core`, then `layoutTokens`.
      - Without a highlighter, it returns `plain` scenes.
    - _Requirements: 8.4, 8.5, 8.6, 8.7, 11.1_

  - [ ]* 5.7 Write the highlighter, constants, and scene timing tests
    - Create `src/reels/prepare-code.test.ts`. Its single real highlighter loads only `typescript`, created once. It checks synced keys, the `text` fallback for an unknown language, and the `plain` result for a `null` highlighter.
    - Create `src/reels/constants.test.ts`. It checks that `REEL_WIDTH`, `REEL_HEIGHT`, and `REEL_FPS` equal the Demo_Feed manifest `composition`, and that `GRAMMAR_SET` equals the expected 26 ids.
    - Create `src/reels/scene-timing.test.ts`. Slot 0 starts at 0, slots are contiguous, and the last slot ends at `durationInFrames`.
    - _Requirements: 6.2, 7.1, 7.3, 8.4, 8.5, 8.7_

  - [x] 5.8 Implement Code_Transition, PlainCode, and ReelComposition
    - Create `src/reels/CodeTransition.tsx`.
      - It renders the `path` header and a gutter that crossfades from `before.startLine + i` to `after.startLine + i`.
      - Segments are absolutely positioned spans (`left` in `ch`, `top` in `em`), using `tokenFrameStates` and `transitionProgress`.
      - The code area uses `white-space: pre`, `tab-size: 4`, the `codeFontSize` size, and `overflow: hidden`.
    - Create `src/reels/PlainCode.tsx`. It shows uncolored `<pre>` text: the `before` lines while progress < 0.5, then the `after` lines, with the same gutter.
    - Update `src/reels/SceneView.tsx`. A `code` Scene renders `CodeTransition` for `kind: "tokens"` and `PlainCode` for `kind: "plain"`.
    - Create `src/reels/ReelComposition.tsx` with `ReelInputProps`.
      - It renders an `AbsoluteFill` with the `THEME.bg` background.
      - Each Scene gets one `Sequence` per `sceneSlots` slot. An inner component reads `useCurrentFrame()` and renders `<SceneView scene frame code={code[i]} />`.
    - _Requirements: 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.5, 8.7, 8.8_

  - [ ]* 5.9 Write the Code_Transition component tests
    - Create `src/reels/CodeTransition.test.tsx`. It renders prepared `plain` and hand-built `tokens` scenes at frames 0 and D-1.
    - It asserts the `path` header, the gutter numbers from `startLine`, the before and after text, and the verbatim tabs and `[REDACTED]` in the DOM text.
    - _Requirements: 8.1, 8.3, 8.7, 8.8_

- [x] 6. Checkpoint: reel compositions
  - Ensure all tests pass, ask the user if questions arise.
  - Run `pnpm typecheck`, `pnpm test`, and `pnpm build` at the workspace root.

- [x] 7. Implement the Studio UI in `src/ui/`
  - [x] 7.1 Implement the studio reducer
    - Create `src/ui/studio-reducer.ts` with `KindFilter`, `LoadStatus`, `StudioState`, `StudioAction`, `studioReducer`, `visibleReels`, `stepIndex` (clamps with no wrap, D5), and `activeAnnouncement`.
    - `feed-loaded` does the following:
      - resets `kindFilter` to `all` and `activeIndex` to 0;
      - clears the alerts;
      - builds the status text from the skipped count, the parse issue count, the empty-github message, and the active announcement.
    - `load-failed` and `load-cancelled` keep `feed`. `load-failed` sets `alertLines` from `formatLoadError`.
    - `filter-changed` resets `activeIndex`, and `active-changed` clamps it and announces the Active_Reel.
    - _Requirements: 4.2, 4.6, 4.7, 4.9, 5.4, 5.7, 9.9, 9.11, 9.12, 9.16, 10.9_

  - [ ]* 7.2 Write the studio reducer unit tests
    - Create `src/ui/studio-reducer.test.ts`. It checks:
      - `feed-loaded` resets the filter and the active index;
      - every `load-failed` kind and `load-cancelled` keep the previous `feed`;
      - `stepIndex` stays in bounds at the first and last index;
      - the `Reel <position> of <count>: <title>` text;
      - the empty github feed message and the skipped and issue counts in the status text.
    - _Requirements: 4.2, 4.6, 4.7, 4.9, 5.7, 9.9, 9.16_

  - [x] 7.3 Implement the feed loader hook
    - Create `src/feed/use-feed-loader.ts` with `useFeedLoader(dispatch, fetchImpl?)`, which returns `loadDemo`, `fetchRepo`, `loadFile`, and `cancel`.
      - Load generations and `AbortController` follow DD7.
      - `fetchRepo` validates with `toRepoTarget` first. An invalid URL dispatches `url-invalid` and issues zero requests.
      - Progress dispatches `load-progress`.
      - A load result dispatches only while its generation is current.
      - `loadFile` checks the size, reads the file, then routes `.json` files to `loadStoryboardText` and other files to `loadGitLogText`.
    - _Requirements: 3.8, 9.2, 9.3, 9.6, 9.7, 9.8, 9.9, 9.10, 10.2, 10.3, 10.4, 10.7_

  - [ ]* 7.4 Write the feed loader hook tests
    - Create `src/feed/use-feed-loader.test.tsx`. It checks that a new load aborts the earlier one and discards its late result, that `cancel` keeps the Current_Feed, and that an invalid URL makes zero `fetchImpl` calls.
    - _Requirements: 9.3, 9.9, 9.10_

  - [x] 7.5 Implement the shell support components
    - Create `src/ui/use-reduced-motion.ts`. It uses `matchMedia` with a `false` fallback and subscribes to changes.
    - Create `src/ui/StatusRegion.tsx`. It renders `role="status" aria-live="polite"`, and a `role="alert"` with one line per entry when `alertLines` is non-empty.
    - Create `src/ui/ShortcutHint.tsx` with the static shortcut text.
    - Create `src/ui/StudioHeader.tsx` with:
      - the `<h1>kiro-shorts studio</h1>` heading;
      - the Feed_Source label and `manifest.source`;
      - `<n> reels`;
      - a `Narrated` badge for `mode === "narrated"`;
      - the Exclusion_Summary with the count only.
    - _Requirements: 2.1, 2.6, 6.5, 10.10, 11.2, 11.3, 12.4, 12.5, 12.6_

  - [x] 7.6 Implement the Input_Bar
    - Create `src/ui/InputBar.tsx`, a `<form>` with these controls:
      - the labelled `Public GitHub repository URL` input;
      - the inline error `<p id="repo-url-error">`, linked through `aria-describedby` and with `aria-invalid` only when present;
      - `Fetch` (submit, disabled while loading) and `Cancel` (enabled only while loading);
      - the labelled `Load git log or storyboard file` file input with `accept=".txt,.log,.patch,.diff,.json"`, whose value resets after each selection;
      - `Load Demo`.
    - Submitting the form covers both the Fetch click and Enter.
    - _Requirements: 3.8, 9.1, 9.2, 9.3, 9.8, 10.1, 12.1_

  - [x] 7.7 Write the Input_Bar component tests
    - Create `src/ui/InputBar.test.tsx`. It covers:
      - the label texts;
      - an invalid URL, which shows the inline error with `aria-describedby` and makes zero `fetch` calls;
      - Enter submits the form;
      - the Fetch and Cancel disabled states while loading;
      - file selection calls `loadFile`;
      - Load Demo calls `loadDemo`.
    - _Requirements: 3.8, 9.1, 9.2, 9.3, 9.8, 10.1, 13.3, 13.5_

  - [x] 7.8 Implement the Filter_Tabs
    - Create `src/ui/FilterTabs.tsx`, a `role="tablist" aria-label="Reel kinds"` element.
      - Tabs are `<button role="tab" id="tab-<key>" aria-selected aria-controls="feed-panel">` in `KIND_ORDER` after All, each labelled `<Kind_Label> <count>`.
      - Focus uses a roving `tabIndex`. ArrowRight and ArrowLeft wrap, and Home and End jump to the ends.
      - Activation is manual, by click, Enter, or Space.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 12.1_

  - [x] 7.9 Write the Filter_Tabs component tests
    - Create `src/ui/FilterTabs.test.tsx`. It covers the tab order and labels with counts, the ARIA roles and `aria-selected`, the arrow key wrap in both directions, Home and End, and the activation callback.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 13.3_

  - [x] 7.10 Implement the poster, the error boundary, and the Reel_Player
    - Create `src/ui/ReelPoster.tsx`. It shows the title, the Kind_Label, and `<seconds>s` from `Math.round(durationInFrames / REEL_FPS)`.
    - Create `src/ui/ReelErrorBoundary.tsx`, a class error boundary that renders `This reel could not be rendered`.
    - Create `src/ui/ReelPlayer.tsx`, which mounts `<Player>` with the props from the design:
      - `component={ReelComposition}` and memoized `inputProps={{ reel, code }}`;
      - the `REEL_*` constants, and `durationInFrames` from the Reel;
      - `controls`, `initialFrame={0}`, and `autoPlay={!reducedMotion}`;
      - `initialVolume={0}`, `showVolumeControls={false}`, `spaceKeyToPlayOrPause={false}`, and `clickToPlay`;
      - `errorFallback`.
    - Leave `acknowledgeRemotionLicense` unset.
    - Expose `toggle()` through `useImperativeHandle`. A mount effect calls `seekTo(0)`, then `play()` unless reduced motion is requested.
    - _Requirements: 6.2, 6.3, 6.4, 6.5, 6.6, 6.8, 11.1, 11.7_

  - [x] 7.11 Implement the Reel_Card
    - Create `src/ui/ReelCard.tsx`, an `<article aria-label="<Kind_Label>: <title>" aria-current>` element. It renders:
      - `ReelPoster` when the card is not active;
      - `Preparing code…` while the highlighter is loading;
      - otherwise `ReelErrorBoundary` around `ReelPlayer`, with `prepareReelCode` memoized on `reel.id` and the highlighter.
    - When the highlighter has failed, it passes `null` to `prepareReelCode`, which gives plain code.
    - _Requirements: 6.1, 6.7, 6.8, 8.4, 8.6, 8.7, 12.3_

  - [ ]* 7.12 Write the Reel_Player and Reel_Card tests
    - Create `src/ui/ReelPlayer.test.tsx`. It mocks `@remotion/player` with a component that records its props, then asserts:
      - the composition size and fps come from the constants, and the duration comes from the Reel;
      - `controls` and `initialFrame` 0 are set;
      - `autoPlay` is true, or false under reduced motion;
      - `initialVolume` is set and `spaceKeyToPlayOrPause` is false.
    - Create `src/ui/ReelCard.test.tsx` with `ReelPlayer` mocked. It checks the poster fields, `Preparing code…`, the error boundary message, and the accessible name.
    - _Requirements: 6.2, 6.3, 6.4, 6.5, 6.8, 8.6, 11.7, 12.3_

  - [x] 7.13 Implement the feed keys and the Feed_View
    - Create `src/ui/feed-keys.ts`.
      - Keys map to intents: ArrowDown and PageDown → next, ArrowUp and PageUp → previous, Space and k/K → toggle.
      - All intents are ignored for text field targets.
      - `toggle` is also ignored for buttons and for targets inside the Player.
    - Create `src/ui/FeedView.tsx`. Its structure is:
      - a `role="tabpanel" id="feed-panel" aria-labelledby="tab-<filter>"` wrapper;
      - a focusable `section` with `aria-label="Reel feed"` and one `ReelCard` per Visible_Reel, keyed by `reel.id`;
      - `nav` Previous and Next buttons with disabled ends, and the `<position> / <count>` indicator;
      - the empty-filter message when zero Reels are visible.
    - Its behavior is:
      - Handled keys call `preventDefault()`.
      - When the active index changes, `scrollIntoView` runs with `behavior` set to `auto` under reduced motion and `smooth` otherwise.
      - `onScroll` is debounced by 120 ms, then dispatches the snapped index when it changes.
      - The `toggle` intent calls the Player's `toggle()`.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.10, 4.11, 5.3, 5.8, 6.1, 6.6, 6.7, 12.3, 12.6_

  - [x] 7.14 Write the Feed_View component tests
    - Create `src/ui/FeedView.test.tsx` with `ReelPlayer` mocked through `vi.mock`. It covers:
      - one card per Visible_Reel;
      - ArrowDown, PageDown, ArrowUp, and PageUp navigation;
      - the Previous and Next buttons, disabled at the ends with the Active_Reel unchanged;
      - the position indicator;
      - keys ignored inside a text field;
      - the Space and K toggle call;
      - the empty-filter message;
      - exactly one Player mounted;
      - scroll snap selecting the Active_Reel, tested with `vi.useFakeTimers()`.
    - _Requirements: 4.1, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.10, 4.11, 5.8, 6.1, 6.6, 13.3_

- [x] 8. Wire the Studio_Shell and enforce the boundaries
  - [x] 8.1 Wire everything together in App.tsx
    - Rewrite `src/App.tsx` as the Studio_Shell.
      - It imports `./theme/studio.css` and renders `<ThemeStyle />`.
      - `useReducer(studioReducer, …)` builds its initial state from `buildDemoFeed()` in the initializer, with zero network requests.
      - It calls `useFeedLoader(dispatch)` and `useHighlighter()` once.
    - The DOM and Tab order is StudioHeader, InputBar, ShortcutHint, FilterTabs, FeedView, then StatusRegion.
    - Announce the first Active_Reel on start.
    - Keep `src/main.tsx` mounting `<App />` with `createRoot` into `#root`, unchanged.
    - _Requirements: 1.6, 2.1, 2.6, 3.1, 3.8, 4.2, 5.7, 9.6, 11.1, 12.2_

  - [x] 8.2 Update the App smoke test
    - Update `src/App.test.tsx`. It checks:
      - the `kiro-shorts studio` header;
      - the Demo source label and Reel count;
      - the order of the landmark controls (Input_Bar before Filter_Tabs before Feed_View);
      - the shortcut hint;
      - the Exclusion_Summary or Narrated badge when the matching feed is loaded;
      - zero `fetch` calls on mount.
    - _Requirements: 2.1, 2.6, 3.1, 9.6, 10.10, 11.2, 12.2, 12.5, 13.5_

  - [x] 8.3 Write the static boundary checks
    - Create `src/boundaries.test.ts`. It reads sources with `import.meta.glob("./**/*.{ts,tsx}", { query: "?raw", eager: true })` and `package.json` with `?raw`, and asserts:
      - every Source_File has 250 lines or fewer and follows the naming rules (kebab-case `.ts`, PascalCase `.tsx`, plus `main.tsx`, `index.ts`, and the `vite-env.d.ts` exception);
      - zero `@kiro-shorts/core-parser/` deep imports;
      - `fetch(` appears only in `feed/github-client.ts`;
      - non-test files under `reels/` contain no `Date`, `performance.now`, `Math.random`, `crypto`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `Intl`, or `toLocale`;
      - no `localStorage`, `sessionStorage`, `indexedDB`, or `document.cookie`;
      - no analytics, telemetry, or LLM SDK imports;
      - exact dependency versions only, no `fast-check`, and `remotion` equal to `@remotion/player`.
    - _Requirements: 1.1, 1.4, 1.5, 7.2, 11.4, 11.5, 11.6, 11.7, 13.7_

- [x] 9. Final checkpoint: full workspace verification
  - Ensure all tests pass, ask the user if questions arise.
  - Run `pnpm build`, `pnpm typecheck`, and `pnpm test` at the workspace root. Each exits with code 0, and the web-studio suite finishes in under 30 seconds.
  - _Requirements: 1.7, 13.8_

- [x] 10. Self feed: this repository's own history as the start feed
  - [x] 10.1 Build the Self_Feed in Node
    - Create `build/self-feed.ts` (git log, `.kiro/` files, shared pipeline, serialized payload) and `build/self-feed-plugin.ts` (`virtual:self-feed`, loaded with `runnerImport`, `null` under Vitest, warning and `null` on failure).
    - Register the plugin in `vite.config.ts` and add `build` to the tsconfig `include`.
    - _Requirements: 14.1, 14.2, 14.3, 14.6_
  - [x] 10.2 Use the Self_Feed in the Studio
    - Add `src/feed/self-feed-payload.ts`, `src/feed/load-self.ts`, the `self` Feed_Source labelled `This repository`, `loadSelf` in the feed loader, and the `This Repo` Input_Bar button.
    - Start with the Self_Feed when it is available, otherwise the Demo_Feed.
    - Allow the `virtual:self-feed` specifier in `boundaries.test.ts` and declare its type in `src/vite-env.d.ts`.
    - _Requirements: 3.1, 14.4, 14.5_
  - [x] 10.3 Write the Self_Feed loader tests
    - Create `src/feed/load-self.test.ts`: `null` under Vitest, `null` payload, a valid payload, invalid JSON, and zero Reels.
    - _Requirements: 14.4, 14.6_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP. The Requirement 13 suites stay required: the Demo_Feed, git log, storyboard, GitHub, and Repo_Fetcher loader tests, the Scene_View, Input_Bar, Filter_Tabs, and Feed_View component tests, the App smoke test, and the boundary checks.
- This spec contains no property-based tests and adds no `fast-check` dependency (D8). The Correctness Properties in design.md are covered by example-based tests.
- Only `prepare-code.test.ts` creates a real Shiki highlighter. Other tests use the `plain` path or mocks, which keeps the suite fast.
- Grammar loading stays as lazy same-origin chunks (DD4), and `acknowledgeRemotionLicense` stays unset (DD10). Both remain open questions for the maintainers.
- Each task references requirement clauses for traceability. Checkpoints run the full workspace build, typecheck, and test.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["1.4", "2.1", "3.1"] },
    { "id": 2, "tasks": ["2.2", "3.2"] },
    { "id": 3, "tasks": ["2.3", "2.4", "3.3", "3.4", "3.6"] },
    { "id": 4, "tasks": ["2.5", "2.6", "3.5"] },
    { "id": 5, "tasks": ["4"] },
    { "id": 6, "tasks": ["5.1"] },
    { "id": 7, "tasks": ["5.2", "5.4"] },
    { "id": 8, "tasks": ["5.3", "5.5", "5.6"] },
    { "id": 9, "tasks": ["5.7", "5.8"] },
    { "id": 10, "tasks": ["5.9"] },
    { "id": 11, "tasks": ["6"] },
    { "id": 12, "tasks": ["7.1", "7.5"] },
    { "id": 13, "tasks": ["7.2", "7.3", "7.6", "7.8", "7.10"] },
    { "id": 14, "tasks": ["7.4", "7.7", "7.9", "7.11"] },
    { "id": 15, "tasks": ["7.12", "7.13"] },
    { "id": 16, "tasks": ["7.14", "8.1"] },
    { "id": 17, "tasks": ["8.2", "8.3"] },
    { "id": 18, "tasks": ["9"] }
  ]
}
```
