# Kiro Shorts IDE extension spike: results

Spike for the decision in `docs/ide-extension-plan.md` (kept in the main
checkout, not on this branch): kiro-shorts ships as an extension that runs
inside Kiro IDE. The spike built a working extension (`apps/ide-extension`),
packaged it as a `.vsix`, and added a "Kiro Shorts: Run Spike Checks" command
that answers the five risk questions inside the IDE.

Branch `spike/ide-extension`, base `808351e`. Date: 2026-12-01.

## Summary

The automated work in this workflow ran outside Kiro IDE: unit tests, bundle
builds, and smoke runs of the recorder from PowerShell. None of the five
questions can be marked yes without evidence from a running Kiro IDE, so all
five are open until the manual checklist below is run.

| # | Question | Answer | Main evidence so far |
| --- | --- | --- | --- |
| 1 | The extension writes `.kiro/hooks/*.json` and a recorder script into the workspace, and Kiro picks the hook up without a restart. | not verified, pending manual run | Install code tested against temp folders; earlier probe saw a running Kiro IDE session pick up a new hook file |
| 2 | Kiro IDE loads global hooks from `~/.kiro/hooks/`. | not verified, pending manual run | Kiro docs list global hooks for CLI V3 only |
| 3 | A webview panel renders the reel stack (React 19, `@remotion/player`, Shiki magic-move) under the webview CSP. | not verified, pending manual run | Strict CSP, no `eval`/`new Function`/`WebAssembly` in the bundle, lazy Shiki chunks |
| 4 | `speechSynthesis` inside the webview has local voices on Windows. | not verified, pending manual run | Probe code and a "Speak a test sentence" button are in the panel |
| 5 | A file watcher on `.kiro/episodes/` reaches the webview within a second of `Stop`. | not verified, pending manual run | Recorder `Stop` takes 210 ms wall time, leaving about 790 ms for watcher and `postMessage` |

## Answers in detail

### 1. Workspace hooks without a restart

- **Answer:** not verified, pending manual run.
- **Evidence:** `test/install-recording.test.ts` shows that "Set Up Episode
  Recording" (Workspace) writes exactly `.kiro/hooks/kiro-shorts-episodes.json`
  and `.kiro/scripts/kiro-shorts-recorder.mjs`, copies the recorder
  byte-identical, creates `.kiro/episodes/.gitignore`, and leaves other hook
  files alone. `test/hook-file.test.ts` checks the v1 hook JSON with seven
  triggers. From the earlier probe (`docs/kiro-hooks-episodes.md`): "A new hook
  file was picked up by an **already running** IDE session within seconds; a
  restart was not needed, despite the docs."
- **How it is checked in the IDE:** the setup command stores
  `{ installedAt, activationId }`. Run Spike Checks answers yes when real
  workspace hook events arrive after `installedAt`. It says "without a
  restart" only when the install happened in the current extension
  activation; after a window reload it asks for a fresh install. It never
  answers no on its own.

### 2. Global hooks from `~/.kiro/hooks/`

- **Answer:** not verified, pending manual run.
- **Evidence:** the Kiro docs describe `~/.kiro/hooks/` for CLI V3 only
  (`docs/kiro-hooks-episodes.md`, "Hook file format"). The extension can
  install global hooks behind a Quick Pick and a modal confirmation that names
  both absolute paths. Global hook commands carry `--scope global`, so their
  events land in `.kiro/episodes/open/global-<session>.jsonl` and are told
  apart from workspace events.
- **How it is checked in the IDE:** yes when global-scope events arrive after
  the global install; no when workspace-scope events arrive after it but no
  global ones do; otherwise not verified.

### 3. Reel stack under the webview CSP

- **Answer:** not verified, pending manual run.
- **Evidence:** the webview bundle uses the same libraries and versions as
  web-studio (React 19.3.1, `@remotion/player` 4.0.547, Shiki 4.6.0 core with
  the JavaScript regex engine, `codeToKeyedTokens` + `syncTokenKeys` from
  `@shikijs/magic-move/core`). Build output from this workflow:
  `dist/webview/webview.js` 774.72 kB (245.32 kB gzip),
  `chunks/github-dark-C-LZuMrd.js` 11.40 kB and `chunks/typescript-bsJCZSQ-.js`
  181.07 kB, loaded by relative `import()`. A text search of the bundle found
  0 `eval(`, 0 `new Function`, 0 `WebAssembly`, and 3 `fetch(` call sites from
  Remotion library code that the probe does not use. The panel CSP
  (`src/host/webview-html.ts`, tested in `test/webview-html.test.ts`) is:

  ```text
  default-src 'none'; img-src <cspSource> data: blob:; media-src <cspSource> data: blob:; font-src <cspSource>; style-src <cspSource> 'unsafe-inline'; script-src 'nonce-<nonce>' <cspSource>; connect-src <cspSource>
  ```

  `test/webview/App.test.tsx` mounts the app in jsdom, which proves the
  message flow but not rendering in a real webview.
- **How it is checked in the IDE:** the webview reports `highlighterReady`,
  `playerMounted`, `framesAdvanced` (from `<Player>` `frameupdate` events) and
  every `securitypolicyviolation`. Yes needs all three plus zero violations;
  an error, a violation, or a player that never advanced is no.

### 4. Local voices on Windows

- **Answer:** not verified, pending manual run.
- **Evidence:** none from a webview yet. The probe calls
  `speechSynthesis.getVoices()`, waits up to 3 s for `voiceschanged`, and counts
  voices with `localService === true`.
- **How it is checked in the IDE:** on `win32`, yes with at least one local
  voice, no with none or without `speechSynthesis`. On another platform the
  answer stays "not verified (ran on <platform>)" with the counts. Pressing
  "Speak a test sentence" confirms by ear.

### 5. Stop to webview within a second

- **Answer:** not verified, pending manual run.
- **Evidence:** smoke run of the bundled recorder in a temp git repository in
  this workflow: `UserPromptSubmit` with the prompt `set API_KEY=abc123`, then
  `Stop` after adding a file. Both calls printed nothing and exited 0. The
  `Stop` call took 210 ms wall time (216 ms in an earlier run of this
  workflow); inside the process, `stoppedAt` to `writtenAt` was 108 ms (git
  snapshot and diff), the rest is Node startup. The episode had the prompt
  `set API_KEY=[REDACTED]` and the change `A b.txt`, and
  `git diff --cached --name-only` stayed empty. The earlier probe measured
  about 300 ms for a `Stop` with a snapshot of this repository.
- **How it is checked in the IDE:** the host watches with both the VS Code
  file watcher and a `node:fs` watch; the webview acknowledges each episode
  and the host stores `webviewReceivedAt - stoppedAt`. Run Spike Checks also
  runs one synthetic `Stop` (session `kiro-shorts-spike-check`). Yes or no
  needs samples from real Kiro `Stop` hooks (threshold 1000 ms); synthetic
  samples alone give "not verified, pending a real Kiro Stop".

## Decisions on the open points

1. **Folder, package and extension name.** Folder `apps/ide-extension`,
   workspace name `@kiro-shorts/ide-extension`, so the `@kiro-shorts/<folder>`
   rule and the workspace tests hold. VS Code manifests reject scoped names,
   so the packaging CLI writes a staged manifest named `kiro-shorts` with
   publisher `savhascelik` (the user's GitHub name): extension id
   `savhascelik.kiro-shorts`, file `kiro-shorts-0.0.1.vsix`. The staged
   manifest drops `private`, `type`, `scripts`, `dependencies` and
   `devDependencies`, so the `.vsix` has no `workspace:*` specifiers and no
   `node_modules`.
2. **Reel reuse without app-to-app imports.** The extension does not import
   web-studio source or build output, because apps must not depend on apps.
   The spike's webview renders a small probe composition with the same
   libraries, versions and configuration, which answers question 3 for the
   stack. Reusing the real reels needs `apps/web-studio/src/reels/` moved into
   `packages/reel-player`; that refactor touches `reel-rendering.md` and
   several boundary tests, so it is a follow-up.
3. **Workspace or global hooks.** Both, behind a Quick Pick. Workspace is the
   default because hooks are documented and observed to work there. Global is
   experimental and needs a modal confirmation that names
   `~/.kiro/hooks/kiro-shorts-episodes.json` and
   `~/.kiro/kiro-shorts/recorder.mjs`. The final default follows the answer to
   question 2.

## Architecture and data flow

```text
Kiro hook (UserPromptSubmit, PostToolUse, PostFile*, PostTaskExec, Stop)
  -> node .kiro/scripts/kiro-shorts-recorder.mjs <Trigger>    (prints nothing, exits 0)
       reads STDIN, redacts the prompt, snapshots the tree with a temp GIT_INDEX_FILE
  -> .kiro/episodes/open/<scope>-<session>.jsonl              (one line per event)
  -> on Stop: .kiro/episodes/<stoppedAt>-<session>.episode.json (tmp + rename)
  -> extension host EpisodeWatcher (VS Code watcher + node:fs watch, first wins)
  -> redactEpisodeForUi (prompt, files, change paths)
  -> postMessage to the webview panel beside the editor
  -> episode list; episodeAck back to the host -> latency sample
```

- `src/extension.ts`: activation, the four commands, the first-run prompt.
- `src/recorder/`: the hook recorder, bundled to one `dist/recorder/recorder.mjs`.
- `src/hooks/`: hook file content and install/remove per scope.
- `src/host/`: panel, CSP, episode watcher, redaction for the UI, latency log,
  spike evidence, report and checks.
- `src/shared/`: the episode contract and the host/webview message guards.
- `src/webview/`: React app with the reel-stack, CSP and speech probes.
- Run Spike Checks writes `.kiro/episodes/spike-results.json` and
  `spike-results.md`, shows the Markdown in the "Kiro Shorts" output channel,
  and shows the table in the panel.

## The `.vsix` and how to install it

File: `e:\hackathons\kiroween2026\kiroween2026\KiroShorts\dist\ide-extension\kiro-shorts-0.0.1.vsix`
(285 KB, 10 files). It is git-ignored build output; rebuild it with
`pnpm build` and `pnpm --filter @kiro-shorts/ide-extension package:vsix`.

- **Kiro IDE:** open the Command Palette, run "Extensions: Install from
  VSIX...", select the file, and reload the window if asked.
- **VS Code with the Kiro extension:** the same command, "Extensions: Install
  from VSIX...", then select the file.

## Manual checklist

1. Open a trusted folder in Kiro IDE.
2. Run "Kiro Shorts: Set Up Episode Recording" and pick Workspace.
3. Run "Kiro Shorts: Open Panel". Keep it open: only episodes that arrive
   while the panel is open produce latency samples for question 5.
4. Without reloading, send Kiro one prompt that edits a file, and watch the
   panel receive the episode.
5. Run "Kiro Shorts: Run Spike Checks".
6. Press "Speak a test sentence".
7. For question 2: run setup again and pick Global, confirm, open a different
   folder that has no workspace hook, send one prompt, and rerun the checks.
8. Paste `.kiro/episodes/spike-results.md` into this report.
9. Remove the global hook with "Kiro Shorts: Remove Episode Recording".

## Follow-ups

- Add a root `.gitignore` entry for `.kiro/episodes/` if the user's
  uncommitted `.gitignore` change does not already have it. The recorder's
  `.kiro/episodes/.gitignore` (`*`) covers it meanwhile. Not edited on this
  branch.
- Disable or delete `.kiro/hooks/episode-probe.json` so it does not record
  next to the extension's hooks. Not edited on this branch.
- Extract `packages/reel-player` from `apps/web-studio/src/reels/` so both
  apps share the real reels.
- Render episodes as reels in the panel.
- File the Open VSX namespace claim for `savhascelik` early; approval is
  manual.
- `@vscode/vsce` 4 needs Node 22; stay on 3.9.2 while the floor is Node 20.19.
- Check the Remotion license terms for redistributing `@remotion/player`
  inside a `.vsix`.
- Add a CI assertion that `apps/ide-extension/dist` holds the three bundles
  after `pnpm build`.
- Install warnings from this workflow: `pnpm install` printed "Ignored build
  scripts: @vscode/vsce-sign, keytar" until both were listed in the root
  `pnpm.ignoredBuiltDependencies` and `pnpm install --force` ran once. No
  "Unsupported engine" warnings. pnpm reports four deprecated
  subdependencies from vsce and jsdom. vsce warns that there is no
  `.vscodeignore` or `files` field (harmless, the stage holds only shipped
  files); a `files` field in the shipping manifest would silence it. Vite
  warns that `webview.js` is over 500 kB.
- The watcher covers only folders open at activation; add
  `onDidChangeWorkspaceFolders`.
