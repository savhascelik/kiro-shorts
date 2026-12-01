---
inclusion: fileMatch
fileMatchPattern: "apps/ide-extension/**"
---

# IDE extension rules

These rules apply to `apps/ide-extension` (`@kiro-shorts/ide-extension`), the extension for Kiro IDE and for VS Code with the Kiro extension. The extension installs Kiro hooks that record each prompt as a local episode, watches the episodes, and shows them in the "Reels" webview view (`kiroShorts.reels`) of the Kiro Shorts Activity Bar container. A right-aligned status bar item shows the recording state and opens the view.

## Hook contract

The recorder (`src/recorder/`, bundled to `dist/recorder/recorder.mjs`) runs inside the user's Kiro session on every hook event, so it must never get in the way.

- It prints nothing to stdout or stderr. With exit code 0, Kiro adds stdout to the agent's context; with a non-zero exit, Kiro sends stderr to the agent as an error and can block the prompt or the tool call.
- It always exits 0. `main()` is wrapped in `.catch(() => {})` and `.finally(() => process.exit(0))`, and every helper returns null or an empty value instead of throwing.
- It reads the hook payload as JSON from STDIN with a 3 s timeout and runs git with a 10 s timeout. Each hook entry has `timeout: 15` seconds.
- Hook commands: workspace scope runs `node .kiro/scripts/kiro-shorts-recorder.mjs <Trigger>`; global scope runs `node "<home>/.kiro/kiro-shorts/recorder.mjs" <Trigger> --scope global`.
- The exit-0 promise holds only once Node runs the script. A missing or pre-20 `node` makes every hook exit non-zero, so setup runs `node --version` (`src/host/node-check.ts`) and installs nothing when it fails or reports a major version below 20.
- Triggers: `UserPromptSubmit`, `PostToolUse`, `PostFileCreate`, `PostFileSave`, `PostFileDelete`, `PostTaskExec`, `Stop`. The IDE has no `SubagentStop`.
- `stoppedAt` is `Date.now()` at the Stop recorder's module load: the closest point to "the Stop hook fired".
- Working-tree snapshots use a temporary `GIT_INDEX_FILE` in the OS temp directory (`git add -A .` then `git write-tree`). The temporary index starts as a copy of the repository's index (`git rev-parse --git-path index`), so git reuses its stat data instead of rehashing every file. The user's index and HEAD are never touched.
- Double-recording rule: the global-scope recorder skips all per-workspace episode work (no `.kiro/episodes/` write, no snapshot) when `<cwd>/.kiro/hooks/kiro-shorts-episodes.json` exists, because the workspace hook records that folder.
- Stream write: the global-scope recorder appends every event, redacted, to the central stream (below), also when it skipped the episode work. The workspace-scope recorder never writes the stream. Only the recorder writes stream files.

## Storage layout

Episodes stay in the workspace, under `.kiro/episodes/`:

```text
.kiro/episodes/
├── .gitignore                          # "*", created when missing, so episodes stay out of git
├── open/<scope>-<sessionId>.jsonl      # events of a running episode, one JSON line each
└── <stoppedAt>-<sessionId>.episode.json # finished episodes, written as .tmp then renamed
```

The global recorder also writes the central stream on the local machine:

```text
~/.kiro/kiro-shorts/
├── recorder.mjs                        # global recorder copy
└── stream/<sessionId>.jsonl            # one file per Kiro session, one StreamEvent per line
```

- Session ids pass `safeSessionId` before they become file names.
- The shapes live in `src/shared/episode.ts` (`EpisodeEvent`, `Episode`) and `src/shared/stream.ts` (`StreamEvent`, schema v1, prompt capped at 2,000 characters, `episodeId` on `Stop`). Parsers validate shapes and never throw.
- The extension never edits the user's root `.gitignore`.

## Redaction

- The recorder runs the prompt through core-parser `redactPrompt` before writing it, to the episode and to the stream. If redaction fails, it stores `prompt: null` and `promptRedactionFailed: true`.
- The host runs `redactEpisodeForUi` on every episode before any `postMessage`: the prompt again, every `files[]` entry and every `changes[].path`. Entries that fail redaction are dropped.
- Tool payloads are never stored. Only `tool_name` is kept from `PostToolUse`; `tool_input` and `tool_response` can hold anything the agent saw or wrote.
- Import redaction only from `@kiro-shorts/core-parser`, never from deep paths.

## Webview CSP

The view HTML comes from `src/host/webview-html.ts`:

```text
default-src 'none'; img-src <cspSource> data: blob:; media-src <cspSource> data: blob:; font-src <cspSource>; style-src <cspSource> 'unsafe-inline'; script-src 'nonce-<nonce>' <cspSource>; connect-src <cspSource>
```

- One module script with a fresh random nonce per document. No `unsafe-eval`, no `wasm-unsafe-eval`, no remote origins.
- One stylesheet: the bundled `codicon.css` (`<link rel="stylesheet">`), which loads `codicon.ttf` from the same folder. Everything else uses inline `style` attributes; `'unsafe-inline'` is allowed for styles alone.
- Shiki uses the JavaScript regex engine (`shiki/engine/javascript`), never the WASM engine. Themes and grammars load as lazy chunks from the extension's own files.
- `localResourceRoots` is limited to `dist/webview`.

## Host and view protocol

- `src/shared/messages.ts` holds the v0.1 protocol. Host to view: `{ type: "state", state: ViewState }`, `{ type: "episodes", episodes }` (newest first, at most 50), `{ type: "episodeReel", id, reel }` (answer to `openEpisode`; `reel` is null when the diff could not be read), `{ type: "stream", events, enabled }` (redacted cross-window events, oldest first, at most 300) and `{ type: "runEpisode", sessionId, at, episode }` (answer to `openRun`). View to host: `{ type: "ready" }`, `{ type: "setup", scope }`, `{ type: "dismissOnboarding" }`, `{ type: "openEpisode", id }`, `{ type: "openFile", episodeId, path, line }` and `{ type: "openRun", sessionId, at }`.
- `openFile` paths are resolved against the episode's own folder (`src/host/open-file.ts`): absolute paths, `..`, NUL and anything outside the folder are refused.
- `ViewState` (`src/shared/view-state.ts`) carries the recording scope (`off`, `workspace`, `global`, `both`), the onboarding mode (`full`, `compact`, `hidden`), every path a setup writes, whether workspace recording is possible, and the last setup error.
- `src/host/reels-view.ts` is the `WebviewViewProvider` (registered with `retainContextWhenHidden`). `src/host/reels-controller.ts` answers the view; `src/host/episode-watcher.ts` is a data source without view coupling.
- The status bar shows `$(record) Shorts`, `$(record) Shorts +N` (N episodes arrived while the view was hidden; showing the view resets N) or `$(circle-slash) Shorts`. Clicking it runs `kiroShorts.openPanel`, which focuses the view.

## Import rules

- `src/shared/` has no Node and no DOM imports. Host, recorder and webview all import it.
- `src/recorder/` uses Node built-ins and core-parser only, never `vscode`. It must bundle into one self-contained file.
- `src/hooks/` and `src/host/recording-state.ts` use Node fs only, so tests run against temp directories without `vscode`.
- `src/webview/` is DOM only: no Node built-ins, no `vscode`. It talks to the host only through `vscode-api.ts`.
- Every message crossing the host/webview boundary passes `isWebviewMessage` or `isHostMessage`; anything else is dropped.
- No network APIs in `src/` (`fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`), no telemetry, analytics or LLM packages, and no import from `apps/web-studio`. `test/source-guard.test.ts` enforces this.

## Writes outside the workspace

- Nothing is written before the user consents, and setup asks exactly once. The consent is either a button on the onboarding card ("Record All Kiro Windows" or "This Workspace Only") or the pick in the one Quick Pick of "Kiro Shorts: Set Up Episode Recording". Both name every absolute path they write. There is no second modal.
- On the first activation in a trusted window with recording off, the host only reveals the view once (globalState `kiroShorts.onboarding.revealed`). It writes no file. There is no first-run notification.
- Episode recording needs a trusted workspace. In Restricted Mode, Kiro runs no hooks; setup says so and stops, and the view is not revealed.
- In Restricted Mode the host runs no git for this window's folders: `openEpisode` answers `reel: null` (Prompt and Activity scenes only) and does not cache it. `episode-diff.ts` always passes `--no-ext-diff` and `--no-textconv`.
- Workspace scope writes only `.kiro/hooks/kiro-shorts-episodes.json`, `.kiro/scripts/kiro-shorts-recorder.mjs` and `.kiro/episodes/` in the open folder.
- Global scope writes `~/.kiro/kiro-shorts/recorder.mjs`, `~/.kiro/kiro-shorts/stream/` and `~/.kiro/hooks/kiro-shorts-episodes.json`; the consent surfaces also say that the recorder then creates a git-ignored `.kiro/episodes/` in each folder where Kiro runs. Remove asks with a Quick Pick and a modal, and deletes only the hook file and the recorder; episodes and stream files stay.
- Recorder refresh on activation (trusted windows only): a workspace recorder copy whose bytes differ from the bundled `dist/recorder/recorder.mjs` is re-copied; the hook file is not touched. A differing global copy is offered once per extension version ("Update" / "Later", globalState `kiroShorts.recorderOffer`) and copied only on "Update".
- Tests and agent sessions never write to the real `~/.kiro/`. Tests pass a temp home directory or mock `homedir`.

## Panel design

The view chrome (onboarding card, episode list, buttons) follows the IDE theme, not a brand palette:

- Colours come only from `--vscode-*` CSS variables. `--vscode-textLink-foreground` is the one accent. No colour literals, no gradients.
- Icons are codicons only (`src/webview/Codicon.tsx`), used where they carry meaning. No emoji.
- No `transition` or `animation` in the chrome. Motion belongs to the reel alone.
- `test/source-guard.test.ts` checks every file under `src/webview/` outside `src/webview/reel/` for colour literals, gradients, transitions, animations and emoji.
- The list view is the onboarding card, the "This workspace" / "All windows" filter (`FilterBar.tsx`, `aria-pressed`) and `EpisodeList.tsx` or `RunList.tsx`. `runs.ts` groups stream events into one run per `UserPromptSubmit` .. `Stop` of a session. Without the stream, "All windows" shows the global consent (`GlobalConsent` in `OnboardingCard.tsx`).
- The detail view (`EpisodeDetail.tsx`) is the back button, the prompt, the reel, `ReelControls.tsx` (codicons `play` / `debug-pause`, a range scrubber, `m:ss` time, the voice toggle) and `ChangedFiles.tsx`. Each file row is a button that posts `openFile` at the file's first changed line. In a narrow side bar the reel text is small, so the file list is the readable path.
## Reels in the view
- Episode reels play with `<Player>` from `@kiro-shorts/reel-player` (`controls={false}`, `clickToPlay={false}`, autoplay unless `prefers-reduced-motion: reduce`), sized to the side bar width and capped so 9:16 fits the view height.
- Compositions live in `src/webview/reel/` and follow `.kiro/steering/reel-rendering.md`: pure functions of (frame, props), no `Date`, `performance.now`, `Math.random`, `crypto`, timers, `requestAnimationFrame`, `Intl` or `toLocale*`, no gradients. `test/source-guard.test.ts` enforces this for `src/webview/reel/**`.
- One change set is one reel: a Prompt scene, an Activity scene (tools and up to six changed files), then the host's code scenes (`buildChangeSetScenes`, at most 3). `episode-timeline.ts` builds the entries, their durations and their narration text.
- The reel canvas keeps the fixed dark reel palette (`REEL_TOKENS`) and the `github-dark` Shiki theme in every IDE theme, so identical input gives identical frames. Prompt and Activity use `REEL_TOKENS.focus` as their one accent.
- `use-episode-code.ts` creates one highlighter without grammars, loads only the scenes' grammars with `ensureGrammars`, then runs `prepareReelCode`; any failure shows plain code.
- The after-side gutter numbers of a code scene open that line: `EpisodeDetail` provides `CodeLineClickContext`, which posts `openFile`.
## Narration voice
- `src/webview/voice.ts` `pickVoice(voices, "en-US")` uses only voices with `localService === true`: an exact language match (case-insensitive, `_` read as `-`), else the same primary language, else none. Never the first voice in the list.
- Without a match there is no speech, and the voice button is disabled with the tooltip "No local English voice on this machine". The reel's on-screen text carries the content.
- The voice is off by default and remembered with the webview `setState`. `use-narration.ts` reads an entry's narration when playback enters it or starts in it, and cancels speech on pause, seek and unmount. Narration is plain text per scene with no catchphrase.

## Packaging

- `build/pack-vsix.ts` stages `dist/host`, `dist/recorder`, `dist/webview` (including `codicon.css` and `codicon.ttf`), `media/` (the Activity Bar icon), `README.md`, the root `LICENSE`, `THIRD_PARTY_NOTICES.md` and a shipping manifest in `dist/vsix-stage/`, then calls the `@vscode/vsce` `createVSIX` API.
- `vite.webview.config.ts` copies `codicon.css` and `codicon.ttf` from `@vscode/codicons` into `dist/webview/`.
- `THIRD_PARTY_NOTICES.md` lists every third-party package bundled into `dist/webview/` with its license text: React, the Shiki packages that `@kiro-shorts/reel-player` brings in (main bundle and lazy grammar and theme chunks), and `@vscode/codicons` (CC-BY-4.0). When a bundled dependency is added or bumped, build the webview with `--sourcemap` into a temporary folder outside the repository and update the list from the `node_modules/.pnpm/<package>@<version>` sources.
- `build/shipping-manifest.ts` renames the package to `kiro-shorts` and drops `private`, `type`, `scripts`, `dependencies` and `devDependencies`, so the `.vsix` carries no `workspace:*` specifier.
- The README has no relative links and no images, because vsce rejects relative links without a `repository` field.
- The `.vsix` goes to `dist/ide-extension/` at the repository root. Never commit it, never publish it, and never install it into the user's IDE from an agent session.
