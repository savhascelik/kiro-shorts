# Kiro Shorts IDE extension v0.1

Version 0.1.0 is the first user-facing release of the Kiro Shorts extension
for Kiro IDE and VS Code with the Kiro extension, after the 0.0.1 spike
(`docs/ide-extension-spike.md`). It records each Kiro prompt as a local
episode, plays it as a 9:16 code reel in a side bar view, lists the prompt
runs of every Kiro window on the machine, and opens changed files at the
changed line.

Branch `feat/ide-extension-v0-1`, base `bfc610d`.

## Architecture and data flow

```text
Kiro hook (UserPromptSubmit, PostToolUse, PostFile*, PostTaskExec, Stop)
  -> recorder.mjs (redacts the prompt, prints nothing, exits 0)
       workspace scope: <folder>/.kiro/episodes/
       global scope:    <folder>/.kiro/episodes/ (unless the folder has its own hook)
                        ~/.kiro/kiro-shorts/stream/<session>.jsonl
  -> extension host
       EpisodeWatcher  (.kiro/episodes/*.episode.json of each folder)
       StreamWatcher   (~/.kiro/kiro-shorts/stream/*.jsonl, last 24 h)
       redaction again (redactEpisodeForUi, redactStreamEventForUi, redactCommits)
  -> Reels webview view (postMessage, shape-checked on both sides)
       list: This workspace (episodes) | All windows (runs)
       detail: reel from @kiro-shorts/reel-player, controls, changed files
  -> openFile -> host -> showTextDocument at the line
```

- The recorder (`apps/ide-extension/src/recorder/`) is bundled into one Node
  script. Hooks copy it into the workspace or into `~/.kiro/kiro-shorts/`.
- The host (`src/extension.ts`, `src/host/`) installs hooks after consent,
  watches episodes and the stream, builds reel data on demand, and opens files.
- An episode reel is built when the user opens an episode. The host runs
  `git diff --no-renames --no-ext-diff --no-textconv -U3 <treeStart> <treeEnd>`
  in the episode's folder (never for this window's folders in Restricted Mode),
  passes the result through core-parser `redactCommits`, and picks at most
  three code scenes with `buildChangeSetScenes`.
- The webview (`src/webview/`) renders the list, the detail view and the reel.
  Reel compositions live in `src/webview/reel/` and follow the reel rendering
  rules: pure functions of the frame and the props.

## The reel player package

`packages/reel-player` (`@kiro-shorts/reel-player`) is a source-only MIT
package shared by the web studio and the extension. It replaces
`@remotion/player` and `remotion`.

- `src/player/`: `<Player>`, `<Thumbnail>`, `PlayerRef`, `Sequence`,
  `AbsoluteFill`, `useCurrentFrame`, `interpolate`, and the `FrameClock`, which
  advances on `requestAnimationFrame` time and follows an `<audio>` element's
  `currentTime` while a narration track plays.
- `src/reels/`: the reel compositions that moved from the web studio, the
  Shiki highlighter, `prepareReelCode`, and `CodeLineClickContext` for
  clickable gutter line numbers.
- The package owns `shiki`, `@shikijs/magic-move` and `react` 19.3.1. The
  extension no longer declares `shiki` or `@shikijs/magic-move` itself.

## Decisions

### Open points

1. **Central event stream: path, format, retention.** Path
   `~/.kiro/kiro-shorts/stream/<safeSessionId>.jsonl`, one file per Kiro
   session; JSON Lines, schema v1 (`src/shared/stream.ts`), prompt redacted and
   capped at 2,000 characters, `episodeId` on `Stop`, tool payloads never
   stored. Only the global recorder writes it, with `appendFileSync`. The host
   prunes on activation: files older than 7 days go, then only the newest 200
   stay. Reasons: the folder sits next to the global recorder the user already
   agreed to, so one folder holds everything global. One file per session means
   two windows never append to the same file. JSONL can be tailed by byte
   offset. Pruning in the host keeps the recorder inside its hook budget of
   about 250 ms per `Stop`.
2. **Panel scope: both, with a filter.** "This workspace" is the default and
   lists this window's episodes as reels. "All windows" shows prompt runs from
   the stream, from every Kiro window and CLI session with the global hook. A
   finished run opens its reel when its episode file is found. Reason: a reel
   needs the git trees of its repository, which is per workspace, while the
   cross-window view is the new capability that Kiro Live Messenger and
   Kiro Boss build on, and a list of runs is its natural form.
3. **Run Spike Checks: removed.** All five spike questions have answers, and
   the spike document keeps the record. The command, its evidence and report
   modules, the latency log, the probes and the results table are gone.
   Keeping them would ship dead diagnostic code and the Remotion probe.
4. **Version 0.1.0** (`kiro-shorts-0.1.0.vsix`): the first user-facing release
   after the 0.0.1 spike.

### Further decisions

- **One consent.** Nothing is written before the user agrees, and setup asks
  once. On the first activation in a trusted window the view opens once and
  writes nothing. The onboarding card lists every absolute path and offers
  "Record All Kiro Windows" and "This Workspace Only"; the button press is the
  consent. The palette command asks with one Quick Pick whose items list the
  paths. Remove keeps its Quick Pick and confirmation, because it deletes
  files. Reason: one clear consent with the paths in view, without a second
  modal or a first-run notification.
- **Recorder refresh.** On activation, a workspace recorder copy that differs
  from the bundled one is re-copied; the user agreed to that scope and the hook
  file is not touched. A differing global copy is offered once per extension
  version ("Update" / "Later"). Reason: stale recorder copies were a spike
  follow-up, and the 0.0.1 global recorder does not write the stream.
- **Double-recording rule.** The global recorder skips all episode work in a
  folder that has its own workspace hook, and still appends the stream event.
  Reason: one episode per prompt, while the cross-window view still sees every
  window.
- **Reel colours.** The reel canvas keeps the fixed dark reel palette and the
  `github-dark` theme in every IDE theme, so identical input gives identical
  frames. The panel chrome uses only `--vscode-*` variables and codicons, with
  no emoji and no gradients. The shared reels dropped their gradients and the
  decorative window dots of the code card. Reason: the reel is the rendered
  video, while the chrome must match the user's IDE.
- **Voice.** `pickVoice(voices, "en-US")` uses only local voices: an exact
  language match, else the same primary language, else none. With no match
  there is no speech, the voice button is disabled with the tooltip "No local
  English voice on this machine", and the on-screen text carries the content.
  Voice is off by default and remembered in the webview state. Narration is
  plain text per scene (the prompt's first sentence, the tool and file counts,
  the path and line range). Reason: the spike machine listed a Turkish voice
  first, which read English text badly.
- **Click to open.** Changed-file rows (at the first changed line) and the
  after-side gutter numbers of a code scene post `openFile`. The host resolves
  the path inside the episode's folder and refuses absolute paths, `..` and
  anything outside it.

## Privacy and retention

- No network calls, no telemetry, no upload. Speech uses local voices only.
- Prompts are redacted by the recorder before they are written, and the host
  redacts prompts, paths, stream events and reel code again before anything
  reaches the view. Tool payloads are never stored.
- Episodes stay in `<folder>/.kiro/episodes/`, which gets its own `.gitignore`
  with `*`. Remove Episode Recording keeps them.
- Stream files stay in `~/.kiro/kiro-shorts/stream/`. The host deletes files
  older than 7 days and keeps at most 200. The view loads only the last 24
  hours, at most 300 events. Remove Episode Recording keeps stream files.

## Known limits

- In a narrow side bar the reel text is small. The changed-file list under the
  reel is the readable path, and the view can be dragged to the wider
  secondary side bar.
- Browsers may block speech until the user has clicked in the panel. Opening
  an episode is such a click; a reel restored without one stays silent until
  the next click.
- Only one reel is built per episode, with at most three code scenes.
- A cross-window run opens a reel only when its episode file can be found in
  the run's folder. Folders recorded only by their own workspace hook show
  their runs under "All windows" only when the global recorder is installed.
- The prompt scene shows the folder name for cross-window runs only.

## Manual Kiro IDE checklist

Run these in Kiro IDE with the packaged
`dist/ide-extension/kiro-shorts-0.1.0.vsix`. Record each result here.

1. **Fresh install.** Install the `.vsix` into Kiro IDE with nothing recorded
   yet and open a trusted folder. The Reels view opens once by itself. Check
   that nothing was written: no `.kiro/hooks/kiro-shorts-episodes.json` in the
   folder and nothing new under `~/.kiro/`.
2. **One-consent global setup.** Press "Record All Kiro Windows" on the card.
   Exactly the listed paths appear: `~/.kiro/kiro-shorts/recorder.mjs`,
   `~/.kiro/kiro-shorts/stream/` and `~/.kiro/hooks/kiro-shorts-episodes.json`,
   with no other file and no second dialog.
3. **Two windows.** Open a second Kiro window on another folder and send a
   prompt in each. Under "All windows" both runs appear with their folder
   names, "running" while Kiro works and a time after `Stop`.
4. **Reel with voice.** Open an episode, turn narration on and play the reel.
   The Prompt, Changes and code scenes play in order, and an English voice
   reads each scene. On a machine without a local English voice the button is
   disabled with "No local English voice on this machine".
5. **Click to open.** Click a changed file in the list, then a line number in
   a code scene. Each time the editor opens that file at that line.
6. **Status bar.** Hide the Reels view and send a prompt. The status bar shows
   `Shorts +1`. Showing the view resets it to `Shorts`.
7. **Remove.** Run "Kiro Shorts: Remove Episode Recording", choose all Kiro
   windows and confirm. `~/.kiro/hooks/kiro-shorts-episodes.json` and
   `~/.kiro/kiro-shorts/recorder.mjs` are deleted; episodes and stream files
   stay.

## Follow-ups

- Update `.kiro/steering/lessons-learned.md` in the user's checkout with the
  v0.1 lessons. That file has uncommitted work there, so this branch does not
  touch it.
- Reserve the Open VSX namespace `savhascelik` before a public release.
- The Remotion lines in the spike document are history: the extension no
  longer bundles Remotion.
