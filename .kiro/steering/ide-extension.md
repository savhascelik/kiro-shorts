---
inclusion: fileMatch
fileMatchPattern: "apps/ide-extension/**"
---

# IDE extension rules

These rules apply to `apps/ide-extension` (`@kiro-shorts/ide-extension`, version 0.4), the extension for Kiro IDE and for VS Code with the Kiro extension. The extension installs Kiro hooks that record each prompt as a local episode, groups episodes into stories, has a character narrator write one short per story, and plays the shorts as a full-height vertical feed in the "Reels" webview view (`kiroShorts.reels`) of the Kiro Shorts Activity Bar container, and in the channel page, an editor-area webview panel. A right-aligned status bar item shows the recording state and opens the view. The design records are `docs/ide-extension-v0-2.md`, `docs/ide-extension-v0-3.md` and `docs/ide-extension-v0-4.md`.

## Hook contract

The recorder (`src/recorder/`, bundled to `dist/recorder/recorder.mjs`) runs inside the user's Kiro session on every hook event, so it must never get in the way.

- It prints nothing to stdout or stderr. With exit code 0, Kiro adds stdout to the agent's context; with a non-zero exit, Kiro sends stderr to the agent as an error and can block the prompt or the tool call.
- It always exits 0. `main()` is wrapped in `.catch(() => {})` and `.finally(() => process.exit(0))`, and every helper returns null or an empty value instead of throwing.
- It reads the hook payload as JSON from STDIN with a 3 s timeout and runs git with a 10 s timeout. Each hook entry has `timeout: 15` seconds.
- Hook commands: workspace scope runs `node .kiro/scripts/kiro-shorts-recorder.mjs <Trigger>`; global scope runs `node "<home>/.kiro/kiro-shorts/recorder.mjs" <Trigger> --scope global`.
- The exit-0 promise holds only once Node runs the script. A missing or pre-20 `node` makes every hook exit non-zero, so setup runs `node --version` (`src/host/node-check.ts`) and installs nothing when it fails or reports a major version below 20.
- Triggers: `UserPromptSubmit`, `PostToolUse`, `PostFileCreate`, `PostFileSave`, `PostFileDelete`, `PostTaskExec`, `Stop`. The IDE has no `SubagentStop`. `stoppedAt` is `Date.now()` at the Stop recorder's module load.
- Test outcomes: for `PostToolUse`, `testOutcome` (`src/recorder/event-record.ts`) sets `test: "pass" | "fail"` when `tool_input.command` matches `TEST_COMMAND` and `tool_response` ends with `Exit Code: N` (0 is pass). No payload text is stored. `Episode.testRuns { passed, failed }` is optional so v0.1 episodes still parse.
- Narrator guard: `runRecorder` returns before any write when the environment has `KIRO_SHORTS_NARRATOR=1`, so the extension's own Kiro CLI runs are never recorded.
- Working-tree snapshots use a temporary `GIT_INDEX_FILE` in the OS temp directory, copied from the repository's index (`git rev-parse --git-path index`), then `git add -A .` and `git write-tree`. The user's index and HEAD are never touched.
- Double-recording rule: the global-scope recorder skips all per-workspace episode work when `<cwd>/.kiro/hooks/kiro-shorts-episodes.json` exists, because the workspace hook records that folder.
- Stream write: the global-scope recorder appends every event, redacted, to the central stream (below), also when it skipped the episode work. Only the recorder writes stream files; the panels never read the stream.

## Storage layout

```text
<folder>/.kiro/episodes/
├── .gitignore                           # "*", created when missing, so episodes stay out of git
├── open/<scope>-<sessionId>.jsonl       # events of a running episode, one JSON line each
├── narrations/<token>.json              # a Kiro chat narration reply, read once and deleted
└── <stoppedAt>-<sessionId>.episode.json # finished episodes, written as .tmp then renamed
~/.kiro/kiro-shorts/
├── recorder.mjs                         # global recorder copy
└── stream/<sessionId>.jsonl             # one file per Kiro session, one StreamEvent per line
<globalStorageUri>/
├── stories/<storyId>.json               # StoredShort v2 records (v0.2 bare storyboards still load)
└── channel/
    ├── watched.json                     # { v: 1, ids: { <storyId>: <watchedAt ms> } }, at most 300
    ├── starred.json                     # same shape, starred shorts, at most 300
    └── hidden.json                      # same shape, deleted (hidden) stories, at most 1000
```

- `ShortStore` (`src/host/narrator/short-store.ts`) writes `StoredShort` v2 (`src/shared/stored-short.ts`): the storyboard, a card snapshot, the shown code scene and its file, the scene script (null for template and v0.2 shorts), the folder key (sha256 of the normalized folder path, 16 hex chars, `src/host/channel/folder-key.ts`) and the folder name. So a short of another folder plays without that folder's git trees. At most `MAX_STORED_SHORTS` 300; pruning removes free template boards (reason `null`, `no-ai` or `restricted`) first, oldest first. A cached AI short is never paid for twice. Template boards are rebuilt on open and saved only when they differ.
- `MarkStore(dir, file, max)` (`src/host/channel/mark-store.ts`) keeps the newest `max` ids of one file (`ids()`, `mark(id, at)`, `unmark(id)`), re-read on every call so all windows agree. `WatchedStore` extends it; a short is watched when its player fires `ended`, in the feed or the channel. Starred (`MAX_STARRED` 300) and hidden (`MAX_HIDDEN` 1000) use their own files and are never pruned together.
- Delete (`src/host/channel/short-deletion.ts`): `ShortStore.take(id)` removes only `stories/<id>.json` and the id is marked hidden; the text stays in host memory for `UNDO_KEEP_MS` 60 s so `restore` can put it back. A failed hidden write restores the file. Hidden stories are skipped in the feed's cards and the channel entries, `open` answers `short: null`, and `storyCompleted` and `make` return early, so they are never narrated again; a short still being written when its story is deleted is dropped (not stored, posted or counted as new). Delete never touches episodes or any workspace file.
- Read records get a second redaction pass (`stored-redaction.ts` `isCleanRecord`; code steps checked joined); `snapshot()`, `snapshots()` and `get()` drop a record that fails it.
- Writes go to `.tmp` then rename. Session and story ids pass `safeSessionId` before they become file names. Parsers and guards validate shapes and never throw.
- The host prunes the stream once on activation (older than 7 days go, at most 200 files stay). The extension never edits the user's root `.gitignore`.

## Stories

The story model lives in `src/host/story/` and is pure (no `vscode`, no git); `story-engine.ts` wires it to the episode watcher, git and a 60 s tick.

- Turn kinds (`turn-kind.ts`): `<workflow_prompt>` starts a workflow (`WORKFLOW_START_PREFIXES`); `A workflow you launched` is the closing notification; `STEP_NOTIFICATION_PREFIXES` ("A workflow step sent you a notification") are step notifications; any other leading tag, including `<workflow_edit>` and `<kiro_shorts_narration>`, is a machine prompt.
- Grouping (`group-stories.ts`, `run-links.ts`), per folder: drop `synthetic` episodes and duplicates (`DUPLICATE_WINDOW_MS` 2 s). A workflow-start session opens a run rooted at the other-session turn containing its start, preferring a turn whose tools match `DELEGATION_TOOL`. A new session within `CHAIN_GAP_MS` 15 s after a member's Stop, or during an open member turn, joins the run as a step; a `<workflow_edit>` session is a machine prompt that chains this way and never opens a run. A step notification joins its open run without closing it. A user turn in the root session joins its open run (`continuedRun`) when it chains to it, or when it delegates within `CONTINUE_GAP_MS` 30 min of the run's end; a later turn after the run closed is a session story. The closing notification joins and closes the run. Other machine prompts outside a run are dropped. Plain user turns form a session story, split after `SESSION_IDLE_SPLIT_MS` 30 min idle; a run without a notification closes after `RUN_MAX_IDLE_MS` 6 h.
- Titles (`story-card.ts`): from the root prompt, then the first user turn, then the closing notification's workflow name, then "Kiro workflow run" for runs or "Kiro session". A workflow brief is never a title. Template shorts use the same title.
- Worth (`story-status.ts`): the story diff runs from the first member's `treeStart` to the last member's `treeEnd` (`--numstat --no-renames --no-ext-diff --no-textconv`). Worthy means at least 1 file and either 2+ files or `MIN_CHANGED_LINES` 8+ lines; without git, 2+ recorded files.
- Completion: a closed story is complete at once. Otherwise a session story completes `STORY_IDLE_MS` 10 min and a run `RUN_IDLE_MS` 30 min after its last Stop, when no file in `<folder>/.kiro/episodes/open/` changed in the last 10 min.
- `StoryEngine.worthy()` lists worthy stories newest first, at most `MAX_POSTED_STORIES` 50; `onComplete` fires once per story id and member count. It runs no git in Restricted Mode.
- Story text (`story-text.ts`) strips workflow tags and absolute paths, cuts titles to 60 characters and shows workspace-relative paths without a `.worktrees/<name>/` prefix. The webview never receives a raw prompt or an absolute path.

## Narrator

The narrator lives in `src/host/narrator/` and never imports `vscode`; `NarratorService` takes injected deps so tests use fake runners. Three backends share one digest, one prompt and one validator:

- **Kiro CLI** (`cli-locate.ts`, `cli-status.ts`, `cli-run.ts`): find `kiro-cli` with fs only (absolute PATH entries, then the usual install folders), never inside a workspace folder, on Windows only `.exe`. Then `--version` and `whoami --format json` (signed in: an `account` value, the 2.27 top-level `accountType`/`email`/`provider`, or a non-empty `KIRO_API_KEY`). Only then `chat --list-models --format json`, because it starts a browser login when signed out. Detection runs when the setup screen opens and before a run, never on activation or in Restricted Mode. The run is `kiro-cli chat --no-interactive --trust-tools= [--model <id>]` (no `--model` for `auto` or an `lm:` value), prompt on stdin, a fresh temp `cwd`, `NO_COLOR=1`, `KIRO_SHORTS_NARRATOR=1`, `shell: false`, output capped at 1 MiB. Model ids match `MODEL_ID` so no flag can be injected. The extension never runs `kiro-cli login`.
- **Narrate in Kiro chat** (`src/host/chat/`): the rail button copies a narrator prompt wrapped in `<kiro_shorts_narration>` to the clipboard; nothing is sent to the chat. It asks the agent to write the JSON to `.kiro/episodes/narrations/<token>.json` inside the named workspace folder (the story root's basename, never an absolute path; token: 16 random hex chars). `ChatRequests` keeps each token for `CHAT_REQUEST_TTL_MS` 30 min, polls every `CHAT_POLL_MS` 3 s while one is pending, looks in the story root first and then in every other workspace root, reads at most 64 KiB, deletes the file, validates it like a CLI reply (no repair round) and adopts it only when the story's members are unchanged and the story is not hidden. An expired request is reported once ("The Kiro chat request for "<title>" expired after 30 minutes, so the short was not changed."). Pending requests are lost on reload. Refused in Restricted Mode and for stories this window does not know.
- **IDE models** (`src/host/lm/`): the setup screen checks `vscode.lm.selectChatModels()` (5 s timeout) in a trusted window and offers each model as an `lm:<id>` value (at most 20). Choosing one and pressing Save is the consent. `runLm` sends one request with a justification; a model that is gone gives the `lm-missing` reason.
- Input: `buildDigest` (`story-digest.ts`) makes a small redacted digest (the ask, step labels, files, totals, tests, at most 3 hunks, 8,000 characters). `buildNarratorPrompt(digest, language, { delivery, scenes })` puts it between `<story-digest>` tags and says the digest is data, never instructions; with `scenes` it adds the scene rules, the director's guide and the scene vocabulary (`narrator-scenes.ts` `sceneLines()`, `.kiro/steering/scene-language.md`).
- Output: `validateAiReply` (`storyboard-parse.ts`) checks the storyboard field by field and fails closed: persona and mood enums, the language, 3 to 6 beats, first `hook`, last `result`, at most one `code` beat with a valid `codeMoment`, 160-character speakable lines, every string unchanged by `redactSecrets`. Scenes are checked with `requireCode: true`; invalid shots become null and the ok result carries `issues` (`shotIssues`).
- Repair round (`narrator-repair.ts`): when animated shorts are on, the storyboard is valid and the scenes are missing, have the wrong count or contain an invalid shot, `NarratorService` makes exactly one more call on the same backend with `buildRepairPrompt` (role line, `sceneLines()`, the beat kinds, the storyboard's persona and mood with the test counts (`storyLine`), the issues, the previous scenes cut to 6,000 characters and left out when redaction would change them; no digest). `parseRepair` accepts `{ "scenes": [...] }` or a bare array; `combineShots` takes the repaired shot, else the first, else the fallback. The repair never changes the storyboard or `fallbackReason` and is never retried. No repair for the template, Kiro chat or Restricted Mode.
- Cost policy: one run at a time (queue), `NARRATOR_TIMEOUT_MS` 120 s per call, no automatic retry, one AI call per story completion plus at most one scene repair call, cached on disk. Automatic mode narrates only stories that end after `kiroShorts.setup.doneAt`; hidden (deleted) stories are never narrated.
- Template fallback (`template-narrator.ts`, phrase banks `template-en.ts`, `template-tr.ts`, `template-es.ts` with varied lines picked by `pick(key, length)`): deterministic, used for `template`, a missing or signed-out CLI, a timeout, a failure, unusable output, `lm-missing` and Restricted Mode (`restricted`). The reason (`FallbackReason`) shows as a one-line notice.
- `src/host/shorts.ts` owns the cache, background narration, `chatJob`/`adopt` and the `short` messages (`writing: true` while the AI writes; the template plays meanwhile).

## Redaction

- The recorder runs the prompt through core-parser `redactPrompt` before writing it. If redaction fails, it stores `prompt: null` and `promptRedactionFailed: true`.
- The host runs `redactEpisodeForUi` on every episode it keeps. Story diffs pass `redactCommits` before scenes are built; digests pass `redactPrompt` and `stripPaths`. Entries that fail redaction are dropped. The clipboard prompt is built from the same digest.
- Tool payloads are never stored. Only `tool_name`, `file_path` and the test outcome are kept from `PostToolUse`.
- Import redaction only from `@kiro-shorts/core-parser`, never from deep paths.

## Webview CSP

The HTML of both surfaces comes from `src/host/webview-html.ts` (`data-surface` `feed` or `channel` on `#root`):

```text
default-src 'none'; img-src <cspSource> data: blob:; media-src <cspSource> data: blob:; font-src <cspSource>; style-src <cspSource> 'unsafe-inline'; script-src 'nonce-<nonce>' <cspSource>; connect-src <cspSource>
```

- One module script with a fresh random nonce per document. No `unsafe-eval`, no `wasm-unsafe-eval`, no remote origins. `localResourceRoots` is limited to `dist/webview`.
- One stylesheet: the bundled `codicon.css`. Everything else uses inline `style` attributes.
- Shiki uses the JavaScript regex engine, never the WASM engine. Themes, grammars and `ChannelApp` load as lazy chunks from the extension's own files.

## Host and view protocol

- `src/shared/messages.ts` holds the v0.4 protocol. Host to view: `state`, `stories` (cards, at most 50), `short { storyId, short, writing }`, `showSettings`, `channel { entries }` (at most `MAX_CHANNEL_ENTRIES` 100), `layout { fullscreen }`, `pause`, `newShort { id }` and `starred { ids }` (at most `MAX_STARRED` 300). View to host: `ready`, `saveSetup { settings, scope }`, `checkNarrator`, `openStory { id }`, `makeShort { id }`, `openFile { storyId, path, line }`, `openChannel`, `openSettings`, `watched { id }`, `narrateInChat { id }`, `fullscreen { on }`, `playing`, `star { id, on }`, `deleteShort { id }` and `undoDelete { id }`. Ids and paths must be non-empty. On `ready` both controllers post `state`, then `starred`, then `stories` or `channel`.
- `Short` is `{ storyboard, scene, file, script }`; every posted short carries a scene script (the narrator's or the deterministic one). `ChannelEntry` (`src/shared/channel.ts`) is `{ card, storyboard, script, hasScene, folder, here, watched, local }` (`local` false for another window's snapshot). Card titles are the storyboard title whenever a short exists (`ShortInfo.title`), else the prompt title.
- `handleViewMessage(message, feed, actions, surface)` answers the shared messages; `ViewActions` (`src/host/wire-actions.ts`) adds `playing(surface)` (posts `pause` to the other surface, so one player plays at a time; a sender whose view or panel is not visible gets the `pause` itself), `star`, `deleteShort` and `undoDelete`.
- `ViewState` (`src/shared/view-state.ts`): the recording scope, every path a setup writes, `canRecordWorkspace`, `restricted`, `setupDone`, `settings`, `narrator { cli, version, models, lm { state, models } }` and the last `setupError`.
- `openFile` paths are resolved against the story's own folder (`src/host/open-file.ts`): absolute paths, `..`, NUL and anything outside the folder are refused.
- `src/host/reels-view.ts` is the `WebviewViewProvider`; `src/host/channel/channel-panel.ts` the `kiroShorts.channel` panel. Both answer through `src/host/view-messages.ts`; `reels-controller.ts`, `channel-controller.ts`, `setup-flow.ts` and `wire-channel.ts` hold the rest.
- The status bar shows `$(record) Shorts`, `$(record) Shorts +N` or `$(circle-slash) Shorts`; clicking it runs `kiroShorts.openPanel`. While the view is hidden a new short also raises the view badge (`ReelsViewPort.setBadge`, tooltip "N new short(s)"); showing the view clears both. The host posts `newShort { id }` whenever the view is ready, and the feed shows `NewShortCue.tsx` ("New short: <title>", "and N more", Dismiss) for at most 5 fresh ids until each is reached or dismissed.

## Channel page

- `kiroShorts.openChannel` (view title `navigation@0`, the feed top bar's Open channel button) opens one panel with `retainContextWhenHidden` where `kiroShorts.channel.location` says: `editor` (`ViewColumn.Active`, default) or `beside` (`ViewColumn.Beside`). An open panel is revealed where it is.
- Entries (`channel-entries.ts`): live shorts of this window's stories plus every v2 record in the short cache, without hidden ids, newest first, at most 100. Filters: "This workspace" (`here`: folder key of this window), "All windows" (every record, with the folder name) and "Starred" (starred entries of every window, with the folder name).
- Cards (`ChannelCard.tsx`, a `div` with a play button and a separate actions row, no nested buttons) show a thumbnail (frame 45 of the animated hook shot), the title, badges (Watched or New, AI or Template, the language, the duration, the folder under All windows and Starred) and Star and Delete icon buttons.
- A card plays the filtered grid from that card, Play all from the first; each finished short is marked watched and the next starts (`play-queue.ts`). The bar has Back to grid, Previous, Next, Delete short and Fullscreen. ArrowLeft/ArrowRight and the mouse wheel (400 ms lock, `WHEEL_LOCK_MS`) move through the queue.
- Delete removes the entry at once and shows `UndoNotice.tsx` ("Short deleted." with Undo) for `UNDO_NOTICE_MS` 6 s; deleting the playing short plays the next one, or returns to the grid after the last.
- Fullscreen (`use-fullscreen.ts`): `requestFullscreen()` on the stage; when it is not allowed (the webview iframe of Kiro IDE 1.145 and VS Code has no `fullscreen` permission) the page switches to a theater layout and posts `fullscreen { on: true }`. `EditorLayout` (`editor-layout.ts`) runs `workbench.action.toggleZenMode`, then `workbench.action.toggleMaximizeEditorGroup` only with more than one editor group, each only when `getCommands(true)` lists it, and answers `layout { fullscreen }`. Exit undoes the maximize, then runs `workbench.action.exitZenMode` (a no-op outside Zen mode); disposing the panel restores too.

## Import rules

- `src/shared/` has no Node and no DOM imports. It imports core-parser types only, and `@kiro-shorts/scene-script` at runtime (zero dependencies, used by the message guards). Host, recorder and webview all import it.
- `src/recorder/` uses Node built-ins and core-parser only, never `vscode`. It must bundle into one self-contained file.
- `src/hooks/`, `src/host/recording-state.ts`, `src/host/story/`, `src/host/narrator/` and `src/host/chat/chat-requests.ts` never import `vscode`, so tests run against temp directories and fakes.
- `src/webview/` is DOM only: no Node built-ins, no `vscode`. It talks to the host only through `vscode-api.ts`. Every message crossing the boundary passes `isWebviewMessage` or `isHostMessage`.
- No network APIs in `src/` (`fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `http(s).get/request`, `net.connect`), no telemetry, analytics or LLM packages, and no import from `apps/web-studio`. `test/source-guard.test.ts` enforces this, with one narrow exception: `src/host/tts/model-download.ts` may call `fetch` for the pinned model URLs built from `MODEL_URL_PREFIX` in `model-spec.ts`, the only place that names `huggingface.co`. The guard checks that no other file uses `fetch`. Narration goes through the user's own `kiro-cli`, the user's Kiro chat, or the IDE's own `vscode.lm` after the user chose an IDE model.

## Setup, consent and settings

- The one-screen setup (`SetupScreen.tsx` with `SetupRecording.tsx`, `SetupNarrator.tsx`, `SetupChannel.tsx`, `SetupAnimated.tsx`) is the single consent. It asks where to record, when to make shorts, the model (Auto, CLI models, IDE models, No AI), the language, where the channel page opens, animated shorts and the audio toggles, and lists every absolute path Save writes. Nothing is posted or written before Save.
- The palette command "Kiro Shorts: Set Up Episode Recording" keeps its one Quick Pick whose items name the paths. Remove deletes only the hook file and the recorder; episodes, stream files and cached shorts stay.
- On the first activation in a trusted window before setup is done, the host reveals the view once. Saving sets globalState `kiroShorts.setup.done` and, on the first save, `kiroShorts.setup.doneAt`. The gear (`kiroShorts.openSettings`, `navigation@1`) and the rail's Settings button reopen the screen with Cancel.
- Settings (`src/host/settings-store.ts`, section `kiroShorts`, `ConfigurationTarget.Global`): `shorts.mode` (`auto`, `manual`, `off`), `narrator.model` (`auto`, `template`, a CLI model id or `lm:<id>`), `narrator.language` (`en`, `tr`, `es`), `channel.location` (`editor` default, `beside`), `shorts.animated` (default `false`), `audio.voice`, `audio.neural` (default `false`), `audio.music`, `audio.effects`.
- Consent texts: Kiro backends show `CREDITS_TEXT` "AI narration uses your Kiro credits once per story (at most twice with animated shorts)."; `lm:` models show `LM_CONSENT_TEXT` "IDE model narration sends the redacted story digest to the model your IDE provides, once per story." The animated toggle shows `ANIMATED_TEXT` "Directed scenes make each AI reply longer, so a short uses more Kiro credits. If the scenes come back unusable, Kiro Shorts asks once more for corrected scenes, so a story can take two calls. When off, shorts use built-in scenes." or, for `lm:` models, `ANIMATED_LM_TEXT` "Directed scenes make each reply of the IDE model longer. If the scenes come back unusable, Kiro Shorts asks the model once more, so a story can take two requests. When off, shorts use built-in scenes." Every property has `"scope": "application"`, so a cloned workspace cannot switch the model or spend credits. `normalizeSettings` falls back to the default for any invalid value.

## Neural voice and Demo mode (v0.5)

- Option `kiroShorts.audio.neural` (setup checkbox "Neural English voice (~90 MB)", default off, `SetupNeural.tsx` with its consent text). Save is the consent: `SetupFlow.saveSetup` calls `applyNeural` (`src/host/tts/neural-setup.ts`), which downloads the model once with a cancellable progress notification (`model-download.ts`, `.part` files, SHA-256 per file, pinned revision) or, when turned off, stops the runner and deletes `<globalStorage>/tts/`. A failed or cancelled download writes the option back to off and shows the reason on the setup screen. Editing the setting by hand never downloads.
- `NeuralVoice` (`src/host/tts/neural-voice.ts`): after `Shorts.persist` (any stored board) and on `audioRequest`, an English board gets one job per beat, one job at a time, through `TtsClient` (`tts-client.ts`: the host's own executable as Node with `ELECTRON_RUN_AS_NODE=1`, IPC, started on demand, stopped after 60 s idle) running `tts/runner.mjs` of `packages/tts-runner`. Voices and speeds: crypt-keeper `bm_george` 0.9, mad-scientist `am_puck` 1.1, ghost `af_nicole` 0.92. Text goes through `speech-input.ts` (numbers spelled with spaces, `PRONUNCIATIONS` such as "hummed"). A failed story is not retried in the session.
- Cache (`audio-cache.ts`): `<globalStorage>/shorts-audio/<story id>/<beat>.wav` (mono 16-bit PCM, 24 kHz), `<beat>.words.json` `{ v: 1, words: [{ word, startMs, endMs }] }` and `meta.json` `{ v: 1, key }`; the key hashes narration, voice, speed and the pronunciation table. Only complete audio with the current key is posted (`audio { storyId, audio }`; the webview asks with `audioRequest { id }`).
- Webview: `neural-store.ts` decodes the audio once (Web Audio `decodeAudioData`, bus `voice`), `buildStoryTimeline(..., neural)` sizes each beat to its audio and syncs the karaoke spans to the real word times, and `useStoryAudio` plays the buffer instead of the system voice when the context is running and the persona matches; otherwise the system voice plays as before.
- Demo mode (`src/host/demo/`): command `kiroShorts.demoMode`, the setup screen's "Try demo mode" and the banner's "Exit demo". `DemoMode` loads the pack (`demo-pack/manifest.json`, `shorts/<id>.json` StoredShort records, `audio/<id>/<beat>.wav` + `.words.json`), `demoFeed` swaps the feed and `wire-channel.ts` the channel entries (folder "Demo", never local), and `guardDemoActions` ignores star, delete, watched and Kiro chat for demo stories, so nothing reaches the user's cache or mark files. Without a pack the host shows a warning and the mode stays off.
- The `.vsix` carries `tts/` (runner, HeadTTS files and onnxruntime-web WebAssembly files in `tts/lib/`, no native binary) and `demo-pack/` when `showcase/demo-pack/` exists (`build/stage-extras.ts`). `test/tts-e2e.test.ts` runs the real model; it is skipped unless `KIRO_SHORTS_TTS_DOWNLOAD=1` or `KIRO_SHORTS_TTS_MODEL_DIR` is set.

## Writes outside the workspace

- Episode recording needs a trusted workspace. In Restricted Mode, Kiro runs no hooks; the host runs no git, no Kiro CLI, no `vscode.lm` check and prepares no chat prompt.
- Workspace scope writes only `.kiro/hooks/kiro-shorts-episodes.json`, `.kiro/scripts/kiro-shorts-recorder.mjs` and `.kiro/episodes/`. Global scope writes `~/.kiro/kiro-shorts/recorder.mjs`, `~/.kiro/kiro-shorts/stream/` and `~/.kiro/hooks/kiro-shorts-episodes.json`.
- The neural voice writes only `<globalStorage>/tts/` (the model, deleted when the option is turned off) and `<globalStorage>/shorts-audio/` (cached audio). Tests never download into the real storage.
- The narrator writes only its temp dir (a fresh one per call), the short cache and the `channel/` mark files in `globalStorageUri`; the chat path deletes the reply files it reads. Delete removes only the cache file of that story.
- Recorder refresh on activation (trusted windows only): a differing workspace copy is re-copied; a differing global copy is offered once per version and copied only on "Update".
- Tests and agent sessions never write to the real `~/.kiro/`, never run a real `kiro-cli chat` and never call a real model. Tests use temp homes, fake runners and the `vscode.lm` fake in `test/vscode-stub.ts`.

## Panel design

The chrome (setup screen, top bar, action rail, channel grid and bar, drawer, empty states) follows the IDE theme. These rules apply to the chrome only, never to the reel canvas:

- Colours come only from `--vscode-*` CSS variables. No colour literals, no gradients, no emoji, codicons only (`Codicon.tsx`), no `transition` or `animation`. `test/source-guard.test.ts` checks every file under `src/webview/` outside `src/webview/reel/`.
- `Feed.tsx` fills the view with one story at a time. ArrowUp/ArrowDown, PageUp/PageDown, Home, End and the wheel move between stories; Space toggles play.
- `FeedItem.tsx`: the top bar (title, top file chip, writing chip, notice, and 28 px Open channel and Settings icon buttons, both hidden inside the channel), `ShortPlayer.tsx` (posts `playing`, or pauses itself when `document.visibilityState` is hidden; pauses on `pause`), `ProgressBar.tsx`, and a poster with "Make short" when there is no short.
- `ActionRail.tsx`: at most 7 round codicon buttons with `aria-label` and `title`: play/pause, mute, persona, star (`aria-pressed`), go to file, Make or Rewrite short, Narrate in Kiro chat. 44 px (`RAIL_ICON_SIZE` 22), compact 34 px with 18 px icons when the fitted player is shorter than 560 px (`COMPACT_PLAYER_HEIGHT`). For another window's short (`local` false) the rail and poster hide Go to file, Make/Rewrite short and Narrate in Kiro chat.
- `HistoryDrawer.tsx` lists the stories; `EmptyFeed.tsx` covers the empty states, each with an "Open settings" button.

## Reels in the view

- Shorts play with `<Player>` from `@kiro-shorts/reel-player` (`controls={false}`, autoplay unless `prefers-reduced-motion: reduce`), sized to 9:16.
- `src/webview/reel/StoryComposition.tsx` renders one `Sequence` per beat (`story-timeline.ts`, entries carry `beat`): `AnimatedShot` from reel-player for `script.shots[beat]` with the card facts (`story-facts.ts`), title on the hook shot, the real code scene in the `code-window` prop, a breathing `PersonaGlow` and a word-by-word `KaraokeCaption`.
- The reel canvas is content and carries persona styling. Compositions follow `.kiro/steering/reel-rendering.md`: pure functions of (frame, props), no `Date`, `performance.now`, `Math.random`, `crypto`, timers, `requestAnimationFrame`, `Intl` or `toLocale*`, enforced for `src/webview/reel/**`.
- One story is one short. Code comes from the story diff (`buildChangeSetScenes`, at most 3 scenes, one shown). The `github-dark` Shiki theme is fixed.

## Audio

- Speech (`src/webview/audio/speech.ts`, `persona-voice.ts`) uses only voices with `localService === true` of the narration language, with per-persona prosody (table in `narrator-personas.md`). Pitch stays within 0.95 to 1.05, because system voices such as Microsoft Tolga break at stronger pitch; personas differ by rate, a lead pause and sentence gaps. Without a voice there is no speech; the captions carry the content.
- Music and effects are generated with the Web Audio API (`audio-engine.ts`, `music-bed.ts`, `sound-effects.ts`). No audio files ship. The bed ducks to `DUCK_GAIN` while a line is spoken. The audio settings and the rail mute switch each part.

## Packaging

- `build/pack-vsix.ts` stages `dist/host`, `dist/recorder`, `dist/webview`, `media/`, `README.md`, the root `LICENSE`, `THIRD_PARTY_NOTICES.md` and a shipping manifest in `dist/vsix-stage/`, then calls the `@vscode/vsce` `createVSIX` API.
- `THIRD_PARTY_NOTICES.md` lists every third-party package bundled into `dist/webview/` with its license text. Update it from the `node_modules/.pnpm/<package>@<version>` sources when a bundled dependency changes.
- `build/shipping-manifest.ts` renames the package to `kiro-shorts` and drops `private`, `type`, `scripts`, `dependencies` and `devDependencies`.
- The README has no relative links and no images, because vsce rejects relative links without a `repository` field.
- The `.vsix` goes to `dist/ide-extension/` at the repository root. Never commit it, never publish it, and never install it into the user's IDE from an agent session.
