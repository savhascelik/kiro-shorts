---
inclusion: fileMatch
fileMatchPattern: "apps/ide-extension/**"
---

# IDE extension rules

These rules apply to `apps/ide-extension` (`@kiro-shorts/ide-extension`, version 0.2), the extension for Kiro IDE and for VS Code with the Kiro extension. The extension installs Kiro hooks that record each prompt as a local episode, groups episodes into stories, has a character narrator write one short per story, and plays the shorts as a full-height vertical feed in the "Reels" webview view (`kiroShorts.reels`) of the Kiro Shorts Activity Bar container. A right-aligned status bar item shows the recording state and opens the view. The design record is `docs/ide-extension-v0-2.md`.

## Hook contract

The recorder (`src/recorder/`, bundled to `dist/recorder/recorder.mjs`) runs inside the user's Kiro session on every hook event, so it must never get in the way.

- It prints nothing to stdout or stderr. With exit code 0, Kiro adds stdout to the agent's context; with a non-zero exit, Kiro sends stderr to the agent as an error and can block the prompt or the tool call.
- It always exits 0. `main()` is wrapped in `.catch(() => {})` and `.finally(() => process.exit(0))`, and every helper returns null or an empty value instead of throwing.
- It reads the hook payload as JSON from STDIN with a 3 s timeout and runs git with a 10 s timeout. Each hook entry has `timeout: 15` seconds.
- Hook commands: workspace scope runs `node .kiro/scripts/kiro-shorts-recorder.mjs <Trigger>`; global scope runs `node "<home>/.kiro/kiro-shorts/recorder.mjs" <Trigger> --scope global`.
- The exit-0 promise holds only once Node runs the script. A missing or pre-20 `node` makes every hook exit non-zero, so setup runs `node --version` (`src/host/node-check.ts`) and installs nothing when it fails or reports a major version below 20.
- Triggers: `UserPromptSubmit`, `PostToolUse`, `PostFileCreate`, `PostFileSave`, `PostFileDelete`, `PostTaskExec`, `Stop`. The IDE has no `SubagentStop`.
- `stoppedAt` is `Date.now()` at the Stop recorder's module load: the closest point to "the Stop hook fired".
- Test outcomes: for `PostToolUse`, `testOutcome` (`src/recorder/event-record.ts`) sets the event field `test: "pass" | "fail"` when `tool_input.command` matches `TEST_COMMAND` (vitest, jest, pytest, `pnpm test` and similar) and `tool_response` ends with `Exit Code: N` (0 is pass). No payload text is stored. `Episode.testRuns { passed, failed }` counts them; it is optional so v0.1 episodes still parse.
- Narrator guard: `runRecorder` returns before any write when the environment has `KIRO_SHORTS_NARRATOR=1`, so the extension's own Kiro CLI runs are never recorded as episodes.
- Working-tree snapshots use a temporary `GIT_INDEX_FILE` in the OS temp directory (`git add -A .` then `git write-tree`). The temporary index starts as a copy of the repository's index (`git rev-parse --git-path index`), so git reuses its stat data instead of rehashing every file. The user's index and HEAD are never touched.
- Double-recording rule: the global-scope recorder skips all per-workspace episode work (no `.kiro/episodes/` write, no snapshot) when `<cwd>/.kiro/hooks/kiro-shorts-episodes.json` exists, because the workspace hook records that folder.
- Stream write: the global-scope recorder appends every event, redacted, to the central stream (below), also when it skipped the episode work. The workspace-scope recorder never writes the stream. Only the recorder writes stream files. The panel no longer reads the stream; it stays the base for later cross-window tools.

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

Shorts are cached in the extension's `globalStorageUri`, never in the workspace: `<globalStorage>/stories/<storyId>.json`, one storyboard per story (`src/host/narrator/short-store.ts`, `.tmp` then rename, at most `MAX_STORED_SHORTS` 300; pruning removes free template boards (reason `null`, `no-ai` or `restricted`) before AI and attempted boards, oldest first). A cached AI short is never paid for twice.

- Session and story ids pass `safeSessionId` before they become file names.
- The shapes live in `src/shared/episode.ts` (`EpisodeEvent`, `Episode`), `src/shared/stream.ts` (`StreamEvent`, schema v1), `src/shared/story.ts` and `src/shared/storyboard.ts`. Parsers and guards validate shapes and never throw.
- The host prunes the stream once on activation (`pruneStream`: older than 7 days go, at most 200 files stay). The extension never edits the user's root `.gitignore`.

## Stories

The story model lives in `src/host/story/` and is pure (no `vscode`, no git); `story-engine.ts` wires it to the episode watcher, git and a 60 s tick.

- Grouping (`group-stories.ts`, `turn-kind.ts`), per folder: drop `synthetic` episodes and duplicates (same session, start and stop within `DUPLICATE_WINDOW_MS` 2 s). A `<workflow_prompt>` or `<workflow_edit>` session opens a workflow run whose root is the other-session turn containing its start, preferring a turn whose tools match `DELEGATION_TOOL` (`/workflow|sub_?agent|delegate/i`). A new session that starts within `CHAIN_GAP_MS` 15 s after a run member's Stop, or during an open member turn, joins the run as a step. A session starting inside a delegating turn joins that turn's story. The `A workflow you launched` notification joins and closes the run. Other machine prompts outside a run are dropped. Plain user turns form a session story, split after `SESSION_IDLE_SPLIT_MS` 30 min idle; a run without a notification closes after `RUN_MAX_IDLE_MS` 6 h.
- Worth (`story-status.ts`): the story diff runs from the first member's `treeStart` to the last member's `treeEnd` (`readTreeNumstat`, `--numstat --no-renames --no-ext-diff --no-textconv`). A story is worth a short when it changes at least 1 file and either 2+ files or `MIN_CHANGED_LINES` 8+ added and removed lines. Without git (Restricted Mode, no trees) the members' recorded changes count and 2+ files are needed. Unworthy stories never appear.
- Completion: a closed story is complete at once. Otherwise a session story completes `STORY_IDLE_MS` 10 min and a run `RUN_IDLE_MS` 30 min after its last Stop, when no file in `<folder>/.kiro/episodes/open/` changed in the last 10 min (`open-activity.ts`).
- `StoryEngine` posts at most `MAX_POSTED_STORIES` 50 story cards, newest first, and fires `onComplete` once per story id and member count. It reads the full diff only for worthy stories and runs no git in Restricted Mode.
- Story text (`story-text.ts`) strips workflow tags and absolute paths, cuts titles to 60 characters and shows workspace-relative paths without a `.worktrees/<name>/` prefix. The webview never receives a raw prompt or an absolute path.

## Narrator

The narrator lives in `src/host/narrator/` and never imports `vscode`; `NarratorService` takes injected deps so tests use fake runners.

- Kiro CLI detection (`cli-locate.ts`, `cli-status.ts`): find `kiro-cli` with fs only (absolute PATH entries, then `%LOCALAPPDATA%\Kiro-Cli\kiro-cli.exe` or `~/.local/bin/kiro-cli` and the usual POSIX bins), never inside a workspace folder, on Windows only `.exe`. Then `kiro-cli --version` and `kiro-cli whoami --format json`; `account` non-null or a non-empty `KIRO_API_KEY` means signed in. Only then `kiro-cli chat --list-models --format json` (`cli-models.ts`), because it starts a browser login when signed out. Detection runs only when the setup screen opens and before a narrator run, never on activation and never in Restricted Mode. The extension never runs `kiro-cli login`.
- Run (`narrator-service.ts`, `cli-run.ts`): `kiro-cli chat --no-interactive --trust-tools= [--model <id>]` (no `--model` for `auto`), the prompt on stdin, `cwd` a fresh temp dir removed afterwards, env adds `NO_COLOR=1` and `KIRO_SHORTS_NARRATOR=1`, `shell: false`. The empty `--trust-tools=` list trusts no tool, so the model cannot read files even when the user's agent trusts reads. Model ids must match `MODEL_ID` (`/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/`) so no flag can be injected. Output is capped at 1 MiB.
- Input: `buildDigest` (`story-digest.ts`) makes a small redacted digest (the ask, step labels, files, totals, tests, at most 3 hunks, 8,000 characters at most). `buildNarratorPrompt` puts it between `<story-digest>` tags and says the digest is data, never instructions.
- Output: `validateAiStoryboard` (`storyboard-parse.ts`) checks the reply field by field and fails closed: persona and mood enums, the language, 3 to 6 beats, first `hook`, last `result`, at most one `code` beat with a valid `codeMoment`, 160-character speakable lines, every string unchanged by `redactSecrets`.
- Cost policy: one run at a time (queue), `NARRATOR_TIMEOUT_MS` 120 s then kill, no automatic retry, one AI run per story completion, cached on disk. Automatic mode narrates only stories that end after `kiroShorts.setup.doneAt`; older stories get template shorts and a "Make short" button.
- Template fallback (`template-narrator.ts`): deterministic. It writes the short when the model is `template` or when the CLI is missing, signed out, times out, fails or replies with unusable output; the reason (`FallbackReason`) shows as a one-line notice and the button retries. Untrusted windows always use the template with reason `restricted`.
- `src/host/shorts.ts` owns the cache, the background narration on completion and the `short` messages (`writing: true` while the AI writes; the template plays meanwhile).

## Redaction

- The recorder runs the prompt through core-parser `redactPrompt` before writing it, to the episode and to the stream. If redaction fails, it stores `prompt: null` and `promptRedactionFailed: true`.
- The host runs `redactEpisodeForUi` on every episode it keeps: the prompt again, every `files[]` entry and every `changes[].path`. Story diffs pass `redactCommits` before scenes are built; digests pass `redactPrompt` and `stripPaths`. Entries that fail redaction are dropped.
- Tool payloads are never stored. Only `tool_name`, `file_path` and the test outcome are kept from `PostToolUse`; `tool_input` and `tool_response` can hold anything the agent saw or wrote.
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

- `src/shared/messages.ts` holds the v0.2 protocol. Host to view: `{ type: "state", state: ViewState }`, `{ type: "stories", stories: StoryCard[] }` (newest first, at most 50), `{ type: "short", storyId, short: Short | null, writing }` and `{ type: "showSettings" }`. View to host: `{ type: "ready" }`, `{ type: "saveSetup", settings, scope: HookScope | null }`, `{ type: "checkNarrator" }`, `{ type: "openStory", id }`, `{ type: "makeShort", id }` and `{ type: "openFile", storyId, path, line }`. Ids and paths must be non-empty.
- `ViewState` (`src/shared/view-state.ts`): the recording scope (`off`, `workspace`, `global`, `both`), every path a setup writes, `canRecordWorkspace`, `restricted`, `setupDone`, `settings`, `narrator { cli: unchecked | checking | missing | signed-out | ready, version, models (at most 100, each a `MODEL_ID`) }` and the last `setupError`.
- `openFile` paths are resolved against the story's own folder (`src/host/open-file.ts`): absolute paths, `..`, NUL and anything outside the folder are refused.
- `src/host/reels-view.ts` is the `WebviewViewProvider` (registered with `retainContextWhenHidden`). `src/host/reels-controller.ts` answers the view; `src/host/setup-flow.ts` saves setup and checks the narrator; `src/host/episode-watcher.ts` is a data source without view coupling.
- The status bar shows `$(record) Shorts`, `$(record) Shorts +N` (N shorts became ready while the view was hidden; showing the view resets N) or `$(circle-slash) Shorts`. Clicking it runs `kiroShorts.openPanel`, which focuses the view.

## Import rules

- `src/shared/` has no Node and no DOM imports, and imports core-parser types only (no runtime code reaches the webview through it). Host, recorder and webview all import it.
- `src/recorder/` uses Node built-ins and core-parser only, never `vscode`. It must bundle into one self-contained file.
- `src/hooks/`, `src/host/recording-state.ts`, `src/host/story/` and `src/host/narrator/` never import `vscode`, so tests run against temp directories and fakes.
- `src/webview/` is DOM only: no Node built-ins, no `vscode`. It talks to the host only through `vscode-api.ts`.
- Every message crossing the host/webview boundary passes `isWebviewMessage` or `isHostMessage`; anything else is dropped.
- No network APIs in `src/` (`fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`), no telemetry, analytics or LLM packages, and no import from `apps/web-studio`. `test/source-guard.test.ts` enforces this. Narration goes through the user's own `kiro-cli` process only.

## Setup, consent and settings

- The one-screen setup (`SetupScreen.tsx` with `SetupRecording.tsx` and `SetupNarrator.tsx`) is the single consent. It asks where to record (All Kiro windows (recommended), This workspace only, Not now), when to make shorts, the model, the language and the audio toggles, and lists every absolute path Save writes. Nothing is posted or written before Save; the Save button ("Save and start recording" when a scope is chosen) is the consent. There is no second modal and no first-run notification.
- The palette command "Kiro Shorts: Set Up Episode Recording" keeps its one Quick Pick whose items name the paths. Remove asks with a Quick Pick and a modal and deletes only the hook file and the recorder; episodes, stream files and cached shorts stay.
- On the first activation in a trusted window before setup is done, the host reveals the view once (globalState `kiroShorts.onboarding.revealed`). It writes no file. Saving sets globalState `kiroShorts.setup.done` and, on the first save, `kiroShorts.setup.doneAt`.
- The gear (`kiroShorts.openSettings`, `view/title` `navigation@1`) reopens the same screen with Cancel.
- Settings (`src/host/settings-store.ts`, section `kiroShorts`, written with `ConfigurationTarget.Global`): `shorts.mode` (`auto`, `manual`, `off`), `narrator.model` (`auto`, `template` or a model id), `narrator.language` (`en`, `tr`, `es`; the AI narrator writes in it, the template narrator uses the phrase banks `template-en.ts`, `template-tr.ts` and `template-es.ts`, and speech uses a local voice of that language or stays silent), `audio.voice`, `audio.music`, `audio.effects`. Every property has `"scope": "application"`, so a cloned workspace cannot switch the model or spend credits. `normalizeSettings` falls back to the default for any invalid value.

## Writes outside the workspace

- Episode recording needs a trusted workspace. In Restricted Mode, Kiro runs no hooks; setup says so, the host runs no git and no Kiro CLI, and the view is not revealed. `episode-diff.ts` always passes `--no-ext-diff` and `--no-textconv`.
- Workspace scope writes only `.kiro/hooks/kiro-shorts-episodes.json`, `.kiro/scripts/kiro-shorts-recorder.mjs` and `.kiro/episodes/` in the open folder.
- Global scope writes `~/.kiro/kiro-shorts/recorder.mjs`, `~/.kiro/kiro-shorts/stream/` and `~/.kiro/hooks/kiro-shorts-episodes.json`; the setup screen also says that the recorder then creates a git-ignored `.kiro/episodes/` in each folder where Kiro runs.
- The narrator writes only its temp dir (removed after the run) and the short cache in `globalStorageUri`.
- Recorder refresh on activation (trusted windows only): a workspace recorder copy whose bytes differ from the bundled `dist/recorder/recorder.mjs` is re-copied; the hook file is not touched. A differing global copy is offered once per extension version ("Update" / "Later", globalState `kiroShorts.recorderOffer`) and copied only on "Update".
- Tests and agent sessions never write to the real `~/.kiro/` and never run a real `kiro-cli chat`. Tests pass a temp home, mock `homedir`, and stub the CLI with fake runners or `process.execPath` and a temp script.

## Panel design

The view chrome (setup screen, top bar, action rail, progress bar, history drawer, empty states) follows the IDE theme, not a brand palette. These rules apply to the chrome only, never to the reel canvas:

- Colours come only from `--vscode-*` CSS variables. `--vscode-textLink-foreground` is the one accent. No colour literals, no gradients.
- Icons are codicons only (`src/webview/Codicon.tsx`), used where they carry meaning. No emoji.
- No `transition` or `animation` in the chrome. Motion belongs to the reel alone.
- `test/source-guard.test.ts` checks every file under `src/webview/` outside `src/webview/reel/` for colour literals, gradients, transitions, animations and emoji.
- `Feed.tsx` fills the view (`100vh`) with one story at a time. ArrowUp/ArrowDown, PageUp/PageDown, Home, End and the wheel (`WHEEL_LOCK_MS` 400) move between stories; Space toggles play. Keys are ignored in form fields and while the drawer is open.
- `FeedItem.tsx`: a top bar with the title, the top file chip (last two path segments, `+N -M`, `+K files`), the writing chip (codicon `sync`) and the notice; the short (`ShortPlayer.tsx`) sized by `use-player-size.ts`; `ProgressBar.tsx`; a poster with "Make short" when there is no short.
- `ActionRail.tsx`: vertical codicon buttons with `aria-label` and `title`: play/pause, mute, persona (cycles look and voice for the open short, not saved), go to file (the code moment's file and line), and Make short / Rewrite short.
- `HistoryDrawer.tsx` (codicon `history`) lists the stories with title, relative time and `+N -M`; Escape closes it and a click jumps. `EmptyFeed.tsx` covers reading the stories (before the host posts the first cards, which it does only after the first story pass), recording off, shorts off and nothing worth a short yet, each with an "Open settings" button.

## Reels in the view

- Shorts play with `<Player>` from `@kiro-shorts/reel-player` (`controls={false}`, `clickToPlay={false}`, autoplay unless `prefers-reduced-motion: reduce`), sized to fit the view's width and height at 9:16.
- `src/webview/reel/StoryComposition.tsx` renders one `Sequence` per beat (`story-timeline.ts`: beat length from words and the persona's words per second, 3 to 10 s, code beats at least 6 s): `HookBeat` (title, persona label, mood), `WorkBeat` (files, line counts, steps or prompts, test runs), `CodeBeat` (the code moment scene with window chrome and accent glow) and `ResultBeat`, with a word-by-word `KaraokeCaption` over each beat.
- The reel canvas is content and carries persona styling: the persona backdrop, accent, glow, a breathing radial gradient and window dots. Compositions follow `.kiro/steering/reel-rendering.md`: pure functions of (frame, props), no `Date`, `performance.now`, `Math.random`, `crypto`, timers, `requestAnimationFrame`, `Intl` or `toLocale*`. `test/source-guard.test.ts` enforces this for `src/webview/reel/**`.
- One story is one short. Code comes from the story diff (`buildChangeSetScenes`, at most 3 scenes, one shown). The `github-dark` Shiki theme is fixed in every IDE theme. `use-story-code.ts` loads only the scene's grammar; any failure shows plain code.

## Audio

- Speech (`src/webview/audio/speech.ts`, `persona-voice.ts`) uses only voices with `localService === true` of the narration language (exact match, else the same primary language, else none; never the first voice in the list), with per-persona rate, pitch and name hints (table in `narrator-personas.md`). Without a voice there is no speech; the captions carry the content.
- Music and effects are generated with the Web Audio API (`audio-engine.ts`, `music-bed.ts`, `sound-effects.ts`): an oscillator pad per mood, a seeded-noise whoosh on each beat, a chime on the code beat and a sting on the result. No audio files ship. The bed ducks to `DUCK_GAIN` while a line is spoken.
- `use-story-audio.ts` starts on play, follows the beats, and stops speech and music on pause, seek and unmount. The settings `audio.voice`, `audio.music`, `audio.effects` and the rail mute switch each part.

## Packaging

- `build/pack-vsix.ts` stages `dist/host`, `dist/recorder`, `dist/webview` (including `codicon.css` and `codicon.ttf`), `media/` (the Activity Bar icon), `README.md`, the root `LICENSE`, `THIRD_PARTY_NOTICES.md` and a shipping manifest in `dist/vsix-stage/`, then calls the `@vscode/vsce` `createVSIX` API.
- `vite.webview.config.ts` copies `codicon.css` and `codicon.ttf` from `@vscode/codicons` into `dist/webview/`.
- `THIRD_PARTY_NOTICES.md` lists every third-party package bundled into `dist/webview/` with its license text: React, the Shiki packages that `@kiro-shorts/reel-player` brings in (main bundle and lazy grammar and theme chunks), and `@vscode/codicons` (CC-BY-4.0). When a bundled dependency is added or bumped, build the webview with `--sourcemap` into a temporary folder outside the repository and update the list from the `node_modules/.pnpm/<package>@<version>` sources.
- `build/shipping-manifest.ts` renames the package to `kiro-shorts` and drops `private`, `type`, `scripts`, `dependencies` and `devDependencies`, so the `.vsix` carries no `workspace:*` specifier.
- The README has no relative links and no images, because vsce rejects relative links without a `repository` field.
- The `.vsix` goes to `dist/ide-extension/` at the repository root. Never commit it, never publish it, and never install it into the user's IDE from an agent session.
