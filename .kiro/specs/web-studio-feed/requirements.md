# Requirements Document

## Introduction

This spec turns `apps/web-studio` from its foundation placeholder into the kiro-shorts studio: a dark, browser-based app that plays a scrollable feed of 9:16 vertical reels. The Studio consumes `@kiro-shorts/core-parser` for every parsing, redaction, feed-building, and validation step, renders reels with `@remotion/player`, and animates code with `@shikijs/magic-move` on top of Shiki.

The Studio has four parts:

1. A Studio_Shell with a dark theme, an Input_Bar, Filter_Tabs, and a Feed_View.
2. A Feed_View that shows one Reel_Card per reel of the current ReelFeedManifest, with up/down navigation and filtering by Reel_Kind.
3. Reel_Compositions under `apps/web-studio/src/reels/` that render every Scene kind of the ReelFeedManifest schema, including magic-move code transitions.
4. Feed_Sources: a built-in Demo_Feed loaded by default, a Repo_Fetcher for Public_Repo_URLs, and a File_Loader for local `git log -p` text and Storyboard_JSON files.

The Studio follows the steering files in `.kiro/steering/` (product, tech, structure, reel-rendering). Testing is lightweight: fast, example-based unit and component tests with Vitest and jsdom.

Out of scope:

- Changes to `@kiro-shorts/core-parser` behavior or its Public_API.
- Running or authoring the Narrator agent `.kiro/agents/reel-director.md`. The Studio only plays Storyboard_JSON files that the Narrator wrote.
- Exporting reels to video files, sharing links, and a CLI.
- Authenticated GitHub requests, private repositories, and GitHub tokens.
- Reading a local repository directory or running git from the browser. Local input is a user-selected `git log -p` text file.

### Decisions recorded for review

These choices resolve open questions in the feature request. Each one is pinned in the acceptance criteria and can be changed during review.

- D1: The Demo_Feed is built at Studio start from bundled Demo_Fixtures (a `git log -p` text and a `.kiro/` File_Map) through the core-parser pipeline, instead of a hand-written manifest. This keeps the demo deterministic, redacted, and schema-valid by construction.
- D2: One fetch of a Public_Repo_URL requests at most 10 commits and at most 25 Kiro_Files, so one fetch issues at most 37 GitHub REST API requests and fits the unauthenticated limit of 60 requests per hour.
- D3: When `extraPath` starts with `/tree/`, the Repo_Fetcher uses the rest of `extraPath` as the ref. Otherwise the Repo_Fetcher uses the repository's default branch.
- D4: A selected file ending with `.json` (case-insensitive) is treated as Storyboard_JSON. Every other selected file is treated as `git log -p` text. The File_Loader rejects files larger than 5 MiB.
- D5: Up/down navigation stops at the first and last reel and does not wrap around.
- D6: The Studio mounts a Reel_Player only for the Active_Reel. Other Reel_Cards show a static Reel_Poster.
- D7: `remotion` is added next to `@remotion/player` at the same exact version, because Reel_Compositions import `useCurrentFrame`, `interpolate`, and `Sequence` from `remotion`.
- D8: The web-studio test suite contains zero property-based tests and adds no `fast-check` dependency, following the user's request for lightweight tests.

## Glossary

Terms reused from the core-parser-engine spec keep their meaning there: Core_Parser, Public_API, Source_File, Code_Unit_Order, Redaction_Mask, Secret, Content_Segment, Exclusion_Record, Parse_Issue, Parsed_Commit, Kiro_File, File_Map, Public_Repo_URL, Repo_URL_Parser, GitHub_Mapper, Redaction_Pipeline, Redacted_Commit, Reel_Kind, Reel_Feed_Builder, ReelFeedManifest, Reel_Feed_Validator, Validation_Error, Deterministic_Mode, Narrator, Storyboard_JSON, Composition_Defaults, and Max_Window_Lines.

- **Studio**: The workspace app `@kiro-shorts/web-studio` at `apps/web-studio`.
- **Studio_Shell**: The root layout of the Studio: header, Input_Bar, Filter_Tabs, Feed_View, and Status_Region.
- **Reel**: One entry of the `reels` list of a ReelFeedManifest.
- **CodeStep**: The `{ code, startLine }` value of the `before` or `after` field of a `code` Scene, as defined in the Core_Parser schema types.
- **Scene**: One entry of the `scenes` list of a Reel, with a Scene `kind` of `problem`, `code`, `result`, `requirement`, `task-progress`, `steering`, `agent`, or `hook`.
- **Current_Feed**: The ReelFeedManifest that the Studio currently displays, together with its Feed_Source label and its Exclusion_Records.
- **Feed_Source**: The origin of the Current_Feed: `demo`, `github`, `git-log-file`, or `storyboard-file`.
- **Feed_Loader**: The Studio module that turns Feed_Source input into a Current_Feed by calling Core_Parser Public_API functions in sequence.
- **Demo_Fixtures**: Bundled, fictional sample data in the Studio: one `git log -p` text and one File_Map of `.kiro/` files.
- **Demo_Feed**: The Current_Feed that the Feed_Loader builds from the Demo_Fixtures.
- **Repo_Fetcher**: The Studio module that downloads commit, tree, and contents payloads for a Public_Repo_URL from `https://api.github.com`.
- **Fetch_Budget**: At most 10 commits and at most 25 Kiro_Files per fetch.
- **File_Loader**: The Studio module that reads a user-selected local file as UTF-8 text.
- **Max_File_Size**: 5 MiB (5,242,880 bytes).
- **Input_Bar**: The Studio form with a Public_Repo_URL text field, a Fetch button, a Cancel button, a file picker, and a Load Demo button.
- **Filter_Tabs**: The tab list with one All tab and one tab per Reel_Kind.
- **Kind_Filter**: The selected tab of the Filter_Tabs: `all` or one Reel_Kind.
- **Visible_Reels**: The Reels of the Current_Feed whose `kind` matches the Kind_Filter (every Reel for `all`), in manifest order.
- **Feed_View**: The vertically scrollable, snap-aligned list of Reel_Cards for the Visible_Reels.
- **Reel_Card**: The 9:16 frame in the Feed_View that shows one Reel.
- **Active_Reel**: The one Visible_Reel whose Reel_Card is selected for playback.
- **Reel_Poster**: The static content of a Reel_Card that is not the Active_Reel: Reel title, Reel_Kind label, and duration in seconds.
- **Reel_Player**: The `@remotion/player` `<Player>` instance that plays the Active_Reel.
- **Reel_Composition**: The React component under `apps/web-studio/src/reels/` that renders a Reel as a pure function of the current frame and its input props.
- **Scene_View**: The part of a Reel_Composition that renders one Scene kind.
- **Code_Transition**: The Scene_View for a `code` Scene, which animates from the `before` CodeStep to the `after` CodeStep with `@shikijs/magic-move`.
- **Highlighter**: The single Shiki highlighter instance with the Reel_Theme and the Grammar_Set.
- **Reel_Theme**: The one fixed dark Shiki theme used by every Code_Transition.
- **Grammar_Set**: The fixed list of Shiki grammars for the language names that the Core_Parser language table produces, plus `text`.
- **Status_Region**: The ARIA live region of the Studio_Shell that announces loading progress, errors, and the Active_Reel.
- **Exclusion_Summary**: The Studio message that reports how many Content_Segments the Redaction_Pipeline excluded for the Current_Feed.
- **Kind_Label**: The display label of a Reel_Kind: `Magic Move` for `commit-magic-move`, `Bugfix` for `bugfix-story`, `Spec → Code` for `spec-to-code`, `Steering` for `steering-brain`, and `Hooks` for `hook-xray`.
- **Studio_Test_Suite**: The Vitest test files of the Studio, run with `vitest run` in the jsdom environment.

## Requirements

### Requirement 1: Package Setup and Boundaries

**User Story:** As a kiro-shorts contributor, I want the Studio's new dependencies pinned and its boundary with core-parser explicit, so that builds are reproducible and parsing logic lives in one place.

#### Acceptance Criteria

1. THE Studio `package.json` SHALL declare `@remotion/player`, `remotion`, `@shikijs/magic-move`, and `shiki` as runtime dependencies with exact pinned versions, with `remotion` at the same version as `@remotion/player`.
2. THE Studio SHALL use only dependency versions whose `engines.node` accepts Node 20.19.0 and whose `peerDependencies` accept React 19.3.1.
3. THE Studio SHALL obtain every parsed, redacted, built, and validated value from Core_Parser Public_API functions imported from `@kiro-shorts/core-parser`.
4. THE Studio Source_Files SHALL contain zero diff parsing, front-matter parsing, secret detection, or manifest validation logic of their own, and zero imports of deep paths into `@kiro-shorts/core-parser/src` or `dist`.
5. THE Studio SHALL contain only Source_Files of 250 lines or fewer, named with kebab-case `.ts` files for modules and PascalCase `.tsx` files for components.
6. THE Studio SHALL keep `src/main.tsx` mounting the root component with `createRoot` into the `#root` element, and SHALL keep `src/reels/placeholder.ts`.
7. THE `pnpm build`, `pnpm typecheck`, and `pnpm test` commands SHALL complete with exit code 0 at the workspace root.

### Requirement 2: Studio Shell and Dark Theme

**User Story:** As a studio user, I want a sleek dark studio layout, so that vertical reels stand out and the studio is comfortable to use.

#### Acceptance Criteria

1. THE Studio_Shell SHALL render a header with the product name `kiro-shorts studio`, the Input_Bar, the Filter_Tabs, the Feed_View, and the Status_Region.
2. THE Studio_Shell SHALL use one dark color palette defined once as shared design tokens and referenced by every Studio component style.
3. THE Studio_Shell SHALL render body text and control labels with a contrast ratio of at least 4.5:1 against their background, and focus indicators with a contrast ratio of at least 3:1.
4. THE Studio_Shell SHALL show a visible focus indicator on every focusable control.
5. WHILE the viewport is at least 360 CSS pixels wide, THE Feed_View SHALL display each Reel_Card at a 9:16 aspect ratio, scaled to fit the available height without cropping.
6. THE Studio_Shell SHALL display the Feed_Source label of the Current_Feed and the number of Reels in the Current_Feed.

### Requirement 3: Demo Feed

**User Story:** As a first-time visitor, I want a rich demo feed loaded by default, so that I can see every reel kind before connecting my own data.

#### Acceptance Criteria

1. WHEN the Studio starts and no Self_Feed is available (Requirement 14), THE Feed_Loader SHALL build the Demo_Feed and set the Demo_Feed as the Current_Feed without any network request.
2. THE Feed_Loader SHALL build the Demo_Feed by passing the Demo_Fixtures through `parseGitLog`, `redactCommits`, `redactKiroFiles`, `parseRedactedArtifacts`, and `buildReelFeed`.
3. THE Demo_Feed SHALL contain at least two Reels each of the Reel_Kinds `commit-magic-move`, `bugfix-story`, and `spec-to-code`, and exactly one Reel each of the Reel_Kinds `steering-brain` and `hook-xray`.
4. THE Demo_Feed SHALL contain at least one Scene of every Scene kind and at least one string containing the Redaction_Mask.
5. THE Demo_Feed SHALL pass `validateReelFeed` with `{ ok: true }`.
6. WHEN the Feed_Loader builds the Demo_Feed twice, THE Feed_Loader SHALL produce ReelFeedManifests for which `serializeReelFeed` returns identical text.
7. THE Demo_Fixtures SHALL contain only fictional names, fictional email addresses using the `example.com` domain, and fictional secret values.
8. WHEN the user activates the Load Demo button, THE Feed_Loader SHALL set the Demo_Feed as the Current_Feed.

### Requirement 4: Vertical Feed Navigation

**User Story:** As a viewer, I want to move through reels one at a time with keys, buttons, or scrolling, so that browsing feels like a shorts feed.

#### Acceptance Criteria

1. THE Feed_View SHALL render one Reel_Card per Visible_Reel in Visible_Reels order.
2. WHEN a Current_Feed is set or the Kind_Filter changes, THE Feed_View SHALL make the first Visible_Reel the Active_Reel and scroll its Reel_Card into view.
3. WHEN the user presses ArrowDown or PageDown while focus is inside the Feed_View, THE Feed_View SHALL make the next Visible_Reel the Active_Reel and scroll its Reel_Card into view.
4. WHEN the user presses ArrowUp or PageUp while focus is inside the Feed_View, THE Feed_View SHALL make the previous Visible_Reel the Active_Reel and scroll its Reel_Card into view.
5. WHEN the user activates the Next or Previous button, THE Feed_View SHALL make the next or previous Visible_Reel the Active_Reel.
6. WHILE the Active_Reel is the first Visible_Reel, THE Feed_View SHALL disable the Previous button and SHALL keep the Active_Reel unchanged on ArrowUp and PageUp.
7. WHILE the Active_Reel is the last Visible_Reel, THE Feed_View SHALL disable the Next button and SHALL keep the Active_Reel unchanged on ArrowDown and PageDown.
8. WHEN the user scrolls the Feed_View and a different Reel_Card becomes the snapped Reel_Card, THE Feed_View SHALL make that Reel_Card's Reel the Active_Reel.
9. WHEN the Active_Reel changes, THE Status_Region SHALL announce the text `Reel <position> of <count>: <title>`.
10. THE Feed_View SHALL display the position indicator `<position> / <count>` for the Active_Reel.
11. WHILE focus is inside a text field, THE Feed_View SHALL leave ArrowUp, ArrowDown, PageUp, and PageDown key presses to the text field.

### Requirement 5: Reel Kind Filter Tabs

**User Story:** As a viewer, I want filter tabs by reel kind, so that I can focus on bugfixes, specs, steering, or hooks.

#### Acceptance Criteria

1. THE Filter_Tabs SHALL render the tabs All, Magic Move, Bugfix, Spec → Code, Steering, and Hooks in that order, using the Kind_Labels for the Reel_Kind tabs.
2. THE Filter_Tabs SHALL show on each tab the count of Current_Feed Reels that the tab selects.
3. THE Filter_Tabs SHALL use the WAI-ARIA tabs pattern: a `tablist` element with an accessible name, `tab` elements with `aria-selected`, and the Feed_View as the `tabpanel` labelled by the selected tab.
4. WHEN the user activates a tab, THE Studio SHALL set the Kind_Filter to that tab.
5. WHEN the user presses ArrowRight or ArrowLeft on a focused tab, THE Filter_Tabs SHALL move focus to the next or previous tab, wrapping from the last tab to the first and from the first to the last.
6. WHEN the user presses Home or End on a focused tab, THE Filter_Tabs SHALL move focus to the first or last tab.
7. WHEN the Current_Feed changes, THE Studio SHALL set the Kind_Filter to `all`.
8. IF the Kind_Filter selects zero Reels, THEN THE Feed_View SHALL display the message `No <Kind_Label> reels in this feed` and render zero Reel_Cards.

### Requirement 6: Reel Playback

**User Story:** As a viewer, I want the active reel to play with familiar controls, so that I can watch, pause, and scrub a code story.

#### Acceptance Criteria

1. THE Feed_View SHALL mount exactly one Reel_Player, for the Active_Reel, and SHALL render a Reel_Poster in every other Reel_Card.
2. THE Reel_Player SHALL use the Active_Reel's Reel_Composition with `compositionWidth`, `compositionHeight`, and `fps` from the Composition_Defaults and `durationInFrames` from the Active_Reel.
3. THE Reel_Player SHALL show controls for play, pause, and seeking.
4. WHEN a Reel becomes the Active_Reel, THE Reel_Player SHALL start at frame 0 and start playing.
5. WHERE the user's system requests reduced motion, THE Reel_Player SHALL start at frame 0 in the paused state.
6. WHEN the user presses Space or K while focus is inside the Feed_View and outside the Reel_Player controls, THE Reel_Player SHALL toggle between playing and paused.
7. WHEN the Active_Reel changes, THE Studio SHALL unmount the previous Reel_Player.
8. IF a Reel_Composition throws while rendering, THEN THE Reel_Card SHALL display the message `This reel could not be rendered` and the Feed_View SHALL keep navigation working.

### Requirement 7: Reel Compositions

**User Story:** As a viewer, I want each scene kind rendered clearly in vertical format, so that every reel kind tells its story.

#### Acceptance Criteria

1. THE Reel_Composition SHALL render each Scene of a Reel in order inside a time slot that starts at the sum of the preceding Scene `durationInFrames` values and lasts the Scene's `durationInFrames`.
2. THE Reel_Composition SHALL compute every visual value from the current frame and the input props only, with zero uses of `Date`, `performance.now`, `Math.random`, `crypto`, timers, locale APIs, or network requests.
3. THE Reel_Composition SHALL read width, height, and frame rate from one shared constants module with the values 1080, 1920, and 30.
4. WHEN a Scene kind is `problem` or `result`, THE Scene_View SHALL render the Scene `title` and `text`.
5. WHEN a Scene kind is `requirement`, THE Scene_View SHALL render the Scene `title` and each entry of `criteria` as a list item.
6. WHEN a Scene kind is `task-progress`, THE Scene_View SHALL render `completedTasks` and `totalTasks` as the text `<completed> / <total> tasks` and a progress bar with the same values.
7. WHEN a Scene kind is `steering`, THE Scene_View SHALL render the `title`, `summary`, `inclusion` mode, and `fileMatchPattern` when present.
8. WHEN a Scene kind is `agent`, THE Scene_View SHALL render the `title` and `summary`.
9. WHEN a Scene kind is `hook`, THE Scene_View SHALL render the `title`, `trigger`, `matcher` when present, `actionType`, and the `command` or `prompt` text.
10. WHEN a Scene has a `narration` string, THE Scene_View SHALL render the narration as a caption.
11. WHEN a Scene field is absent, THE Scene_View SHALL omit the element for that field and render the remaining fields.
12. THE Scene_View SHALL render text that exceeds the Reel_Card width by wrapping lines, and code that exceeds the Reel_Card width by shrinking the font size to fit the longest line, with a minimum of 18 composition pixels.

### Requirement 8: Code Transitions with Magic Move

**User Story:** As a viewer, I want code changes animated token by token, so that I can follow exactly what changed in a hunk.

#### Acceptance Criteria

1. WHEN a Scene kind is `code`, THE Code_Transition SHALL render the `before` CodeStep, animate to the `after` CodeStep with `@shikijs/magic-move`, and hold the `after` CodeStep until the Scene ends.
2. THE Code_Transition SHALL derive the transition progress from the current frame, with the transition occupying the middle third of the Scene's frames.
3. THE Code_Transition SHALL render the Scene `path` and line numbers starting at each CodeStep's `startLine`.
4. THE Studio SHALL create the Highlighter once, with the Reel_Theme and the Grammar_Set, and SHALL tokenize every CodeStep of a Reel before the Reel_Player starts playback of that Reel.
5. IF a Scene `language` is not in the Grammar_Set, THEN THE Code_Transition SHALL tokenize the code with the `text` grammar.
6. WHILE the Highlighter is loading, THE Reel_Card SHALL display the message `Preparing code…` in place of the Reel_Player.
7. IF the Highlighter fails to load, THEN THE Code_Transition SHALL render the CodeSteps as plain monospaced text without token colors.
8. THE Code_Transition SHALL keep code line text verbatim, including leading whitespace, tabs, and the Redaction_Mask.

### Requirement 9: Public GitHub Repository Fetch

**User Story:** As a studio user, I want to paste a public GitHub URL and fetch its recent history as reels, so that I can explore any public repository without cloning it.

#### Acceptance Criteria

1. THE Input_Bar SHALL provide a text field with the visible label `Public GitHub repository URL` and a Fetch button.
2. WHEN the user activates the Fetch button or presses Enter in the URL field, THE Studio SHALL validate the trimmed field value with `parsePublicRepoUrl`.
3. IF `parsePublicRepoUrl` returns an error, THEN THE Input_Bar SHALL display a message for the returned error code next to the URL field, associate the message with the field through `aria-describedby`, and issue zero network requests.
4. WHEN the URL is valid, THE Repo_Fetcher SHALL request the commit list, then each listed commit up to the Fetch_Budget, then the recursive tree of the newest listed commit, then each Kiro_File path from `mapTreePayload` up to the Fetch_Budget, using the request paths from `commitsPath`, `commitPath`, `treePath`, and `contentsPath`.
5. THE Repo_Fetcher SHALL send only `GET` requests to the origin `https://api.github.com`, with the header `Accept: application/vnd.github+json`, with `credentials` set to `omit`, and without an `Authorization` header.
6. THE Repo_Fetcher SHALL issue network requests only after the user activates the Fetch button or presses Enter in the URL field, and SHALL issue zero network requests on page load or in the background.
7. WHEN the Repo_Fetcher has received the payloads, THE Feed_Loader SHALL map the payloads with `mapCommitPayload`, `mapTreePayload`, and `mapContentsPayload`, pass the results through `redactCommits`, `redactKiroFiles`, `parseRedactedArtifacts`, and `buildReelFeed` with the source description `github:<owner>/<repo>`, and set the result as the Current_Feed.
8. WHILE a fetch is in progress, THE Status_Region SHALL announce the progress as `Fetching commit <n> of <total>` or `Fetching .kiro file <n> of <total>`, and THE Input_Bar SHALL disable the Fetch button and enable the Cancel button.
9. WHEN the user activates the Cancel button, THE Repo_Fetcher SHALL abort all pending requests and THE Studio SHALL keep the previous Current_Feed.
10. WHEN a new load starts while an earlier load is in progress, THE Studio SHALL abort the earlier load and discard any result of the earlier load.
11. IF a single-commit or contents request fails, `mapCommitPayload` returns a failure, or `mapContentsPayload` excludes a file, THEN THE Feed_Loader SHALL skip that commit or Kiro_File, continue the fetch, and report the skipped count in the Status_Region.
12. IF the commit list request returns HTTP 404, THEN THE Studio SHALL keep the previous Current_Feed and display the message `Repository not found or not public`.
13. IF the commit list request or the tree request returns HTTP 403 or 429 with the header `X-RateLimit-Remaining` equal to `0`, THEN THE Studio SHALL keep the previous Current_Feed and display the message `GitHub rate limit reached, try again later`.
14. IF the commit list request fails without an HTTP response, THEN THE Studio SHALL keep the previous Current_Feed and display the message `Network error, check your connection`.
15. IF the commit list request returns any other non-2xx HTTP status, THEN THE Studio SHALL keep the previous Current_Feed and display the message `GitHub request failed (HTTP <status>)`.
16. WHEN the fetched feed has zero Reels, THE Studio SHALL set the feed as the Current_Feed and display the message `No reels could be built from this repository`.

### Requirement 10: Local File Upload

**User Story:** As a developer, I want to load a local `git log -p` file or a Narrator Storyboard_JSON file, so that I can turn my own history or a narrated storyboard into reels without any upload.

#### Acceptance Criteria

1. THE Input_Bar SHALL provide a file picker with the visible label `Load git log or storyboard file` that accepts `.txt`, `.log`, `.patch`, `.diff`, and `.json` files.
2. WHEN the user selects a file, THE File_Loader SHALL read the file in the browser as UTF-8 text and SHALL send zero bytes of the file over the network.
3. IF the selected file is larger than Max_File_Size, THEN THE File_Loader SHALL skip reading the file, keep the previous Current_Feed, and display the message `File is larger than 5 MB`.
4. WHEN the selected file name ends with `.json` compared case-insensitively, THE Feed_Loader SHALL validate the text with `parseReelFeedJson`.
5. WHEN `parseReelFeedJson` returns `{ ok: true, manifest }`, THE Feed_Loader SHALL set the manifest as the Current_Feed with the Feed_Source `storyboard-file`.
6. IF `parseReelFeedJson` returns `{ ok: false, errors }`, THEN THE Studio SHALL keep the previous Current_Feed and display the first 5 Validation_Errors as `<code> at <path>` lines, followed by the count of remaining Validation_Errors.
7. WHEN the selected file name does not end with `.json`, THE Feed_Loader SHALL pass the text through `parseGitLog`, `redactCommits`, `parseRedactedArtifacts` with an empty File_Map, and `buildReelFeed` with the source description `git-log:<file name>`, and set the result as the Current_Feed with the Feed_Source `git-log-file`.
8. IF `parseGitLog` returns zero Parsed_Commits, THEN THE Studio SHALL keep the previous Current_Feed and display the message `No commits found. Create the file with git log -p.`
9. WHEN `parseGitLog` returns Parse_Issues alongside at least one Parsed_Commit, THE Studio SHALL set the Current_Feed and report the Parse_Issue count in the Status_Region.
10. WHERE the Current_Feed has the `mode` `narrated`, THE Studio_Shell SHALL display a `Narrated` badge next to the Feed_Source label.

### Requirement 11: Redaction and Local-First Safety

**User Story:** As a developer sharing reels, I want the studio to show only redacted content and keep my data local, so that no secret or repository content leaks from the studio.

#### Acceptance Criteria

1. THE Studio SHALL pass to Reel_Compositions, the Highlighter, and the Reel_Player only ReelFeedManifests returned by `buildReelFeed` or by `parseReelFeedJson` with `{ ok: true }`.
2. WHEN the Current_Feed has one or more Exclusion_Records, THE Studio_Shell SHALL display the Exclusion_Summary `<count> segments hidden because they could not be safely redacted`.
3. THE Exclusion_Summary and every Studio error message SHALL contain zero characters of excluded content, Secret values, or Validation_Error message text derived from manifest string values.
4. THE Studio SHALL send network requests only to the origin `https://api.github.com` and only through the Repo_Fetcher.
5. THE Studio SHALL contain zero telemetry, analytics, error reporting, and remote font or script requests.
6. THE Studio SHALL make zero LLM calls.
7. THE Studio SHALL keep the Current_Feed in memory only and write zero repository content to `localStorage`, `sessionStorage`, IndexedDB, or cookies.

### Requirement 12: Accessibility

**User Story:** As a keyboard or screen reader user, I want every studio control reachable and labeled, so that I can use the studio without a mouse.

#### Acceptance Criteria

1. THE Studio_Shell SHALL give every input, button, and tab an accessible name.
2. THE Studio_Shell SHALL make every interactive control reachable with the Tab key in visual order: Input_Bar, Filter_Tabs, Feed_View.
3. THE Feed_View SHALL be a focusable region with the accessible name `Reel feed` and SHALL give each Reel_Card the accessible name `<Kind_Label>: <title>`.
4. THE Status_Region SHALL use `role="status"` with `aria-live="polite"` for progress and Active_Reel announcements, and the Studio SHALL use `role="alert"` for load errors.
5. THE Studio_Shell SHALL display a keyboard shortcut hint listing ArrowUp, ArrowDown, Space, and the Filter_Tabs arrow keys.
6. WHERE the user's system requests reduced motion, THE Feed_View SHALL scroll Reel_Cards into view without smooth scrolling animation.

### Requirement 13: Lightweight Test Suite

**User Story:** As a kiro-shorts contributor, I want fast, focused unit and component tests, so that the studio stays verifiable without slow property suites.

#### Acceptance Criteria

1. THE Studio_Test_Suite SHALL place tests next to their source as `*.test.ts` or `*.test.tsx` files and run with `vitest run` in the jsdom environment.
2. THE Studio_Test_Suite SHALL contain unit tests for the Feed_Loader with the Demo_Fixtures, a small `git log -p` text, valid and invalid Storyboard_JSON text, and mapped GitHub payload fixtures.
3. THE Studio_Test_Suite SHALL contain component tests for the Filter_Tabs, the Feed_View keyboard and button navigation, the Input_Bar URL validation and file selection, and each Scene_View.
4. THE Studio_Test_Suite SHALL replace `fetch` with a test double and SHALL make zero real network requests.
5. THE Studio_Test_Suite SHALL contain a test that asserts the Repo_Fetcher issues zero requests on page load and zero requests for an invalid Public_Repo_URL.
6. THE Studio_Test_Suite SHALL contain a test that asserts the Demo_Feed contains every Reel_Kind and passes `validateReelFeed`.
7. THE Studio_Test_Suite SHALL contain zero property-based tests, and the Studio `package.json` SHALL declare no `fast-check` dependency.
8. THE Studio_Test_Suite SHALL complete in under 30 seconds on a developer machine with the workspace dependencies installed.

### Requirement 14: Self Feed

**User Story:** As a visitor, I want the studio to open on kiro-shorts' own development history, so that the first reels I see show how this tool was built from its own Kiro specs.

The **Self_Feed** is the Current_Feed built from the repository that contains the Studio. The **Self_Feed_Builder** (`apps/web-studio/build/self-feed.ts`) builds it in Node at dev-server start and at build time, and the `virtual:self-feed` Vite module delivers it to the browser.

#### Acceptance Criteria

1. THE Self_Feed_Builder SHALL read at most 20 of the newest non-merge commits with `git log -p`, excluding `pnpm-lock.yaml` and `dist` output, and the `.kiro/` specs, steering, hooks, and agents files of the working tree, in sorted path order.
2. THE Self_Feed_Builder SHALL pass that input through `parseGitLog` and the shared feed pipeline (`redactCommits`, `redactKiroFiles`, `parseRedactedArtifacts`, `buildReelFeed`), so that only redacted, serialized feed content enters the browser bundle and no raw diff text does.
3. WHEN git is unavailable, no commit is parsed, or the feed has zero Reels, THE Self_Feed_Builder SHALL yield `null` and log one warning.
4. WHEN the Studio starts and the Self_Feed payload passes `parseReelFeedJson` with at least one Reel, THE Studio SHALL set the Self_Feed as the Current_Feed with the Feed_Source label `This repository` and zero network requests.
5. WHEN a Self_Feed is available, THE Input_Bar SHALL show a `This Repo` button that sets the Self_Feed as the Current_Feed.
6. WHILE the Studio_Test_Suite runs, THE `virtual:self-feed` module SHALL be `null`, so no test runs git and the Demo_Feed stays the start feed in tests.
