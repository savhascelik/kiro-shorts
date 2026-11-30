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
| 5 | A file watcher on `.kiro/episodes/` reaches the webview within a second of `Stop`. | not verified, pending manual run | Recorder `Stop` takes 251 ms wall time on this repository and 262 ms on a 20,000-file one, leaving about 740 ms for watcher and `postMessage` |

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
- **Reading "not verified" in the global test:** checklist step 7 sends the
  prompt in a folder without workspace hooks, so that folder can never show
  workspace-scope events, and Run Spike Checks reports "not verified, no hook
  event of either scope" when the global hook did not load. If the tester
  sent a prompt in that folder after the global install and the checks report
  no hook event of either scope, the answer is **no**. Record it by hand in
  this report, because the checks cannot tell "no prompt was sent" from "the
  hook did not load".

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
- **Snapshot cost on larger repositories:** the first recorder started each
  snapshot from an empty temporary index, so git rehashed every file on each
  `UserPromptSubmit` and `Stop`. The recorder now copies the repository's
  index into the temporary index first, so git reuses its stat data
  (`test/tree-snapshot.test.ts` checks that the seeded hash equals the
  empty-index hash and that the user's index is untouched). Wall times of the
  bundled recorder, median of 5 runs each, Node 24.19.0 on Windows:

  | Repository | Recorder | `UserPromptSubmit` | `Stop` |
  | --- | --- | --- | --- |
  | this repository (337 tracked files) | empty index | 271 ms | 336 ms |
  | this repository (337 tracked files) | seeded index | 207 ms | 251 ms |
  | synthetic repository, 20,000 tracked files | empty index | 1446 ms | 1516 ms |
  | synthetic repository, 20,000 tracked files | seeded index | 221 ms | 262 ms |

  With the seeded index, the cost stays close to Node startup plus about
  100 ms on both sizes, leaving about 740 ms of the one-second budget for the
  watcher and `postMessage`.
- **How it is checked in the IDE:** the host watches with both the VS Code
  file watcher and a `node:fs` watch; the webview acknowledges each episode
  and the host stores `webviewReceivedAt - stoppedAt`. Run Spike Checks also
  runs one synthetic `Stop` (session `kiro-shorts-spike-check`). Yes or no
  needs samples from real Kiro `Stop` hooks (threshold 1000 ms); synthetic
  samples alone give "not verified, pending a real Kiro Stop".
  `test/episode-watcher.test.ts` covers the host side with the `vscode` stub
  and real files: an episode reported by both sources is delivered once,
  replays after `ready` produce no latency sample, and the ack of a live
  delivery produces exactly one sample with `webviewReceivedAt - stoppedAt`.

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
(293 KB, 11 files). It is git-ignored build output; rebuild it with
`pnpm build` and `pnpm --filter @kiro-shorts/ide-extension package:vsix`.
The `.vsix` carries `THIRD_PARTY_NOTICES.md` with the license texts of the 31
third-party packages bundled into the webview (React, Shiki and its
dependencies, magic-move, Remotion). Remotion is under the Remotion License,
not MIT: free for individuals, organizations with up to 3 employees,
non-profits and evaluation; larger companies need a Company License.

**Prerequisite:** Node.js 20 or later on PATH. The hooks run the recorder
with `node`; if `node` is missing or older, every hook exits non-zero and
Kiro blocks the prompt. "Set Up Episode Recording" runs `node --version`
first and installs nothing when the check fails
(`test/recording-commands.test.ts`). The check uses the extension host's
PATH, which is normally the PATH Kiro gives its hook shell.

- **Kiro IDE:** open the Command Palette, run "Extensions: Install from
  VSIX...", select the file, and reload the window if asked.
- **VS Code with the Kiro extension:** the same command, "Extensions: Install
  from VSIX...", then select the file.

## Manual checklist

1. Check `node --version` in a terminal (20 or later), then open a trusted
   folder in Kiro IDE.
2. Run "Kiro Shorts: Set Up Episode Recording" and pick Workspace.
3. Run "Kiro Shorts: Open Panel". Keep it open: only episodes that arrive
   while the panel is open produce latency samples for question 5.
4. Without reloading, send Kiro one prompt that edits a file, and watch the
   panel receive the episode.
5. Run "Kiro Shorts: Run Spike Checks".
6. Press "Speak a test sentence".
7. For question 2: run setup again and pick Global, confirm, open a different
   folder that has no workspace hook, send one prompt, and rerun the checks.
   Global-scope events mean yes. If the checks report "no hook event of
   either scope" after that prompt, the answer is no: write it into this
   report by hand (see question 2).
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
  vsce 3.9.2's own dependency ranges resolved `@azure/identity` 4.14.1 and
  nine more `@azure/*` / `@typespec/*` packages that declare
  `engines.node >=22.0.0`. The root `pnpm.overrides` now pins the newest
  versions that still allow Node 20 (listed in `.kiro/steering/tech.md`), and
  `pnpm-lock.yaml` has no `engines.node` floor above 20. `package:vsix` ran
  on Node 24.19.0 in this workflow; a run on Node 20.19 is still open.
- Check with Remotion whether redistributing `@remotion/player` inside a
  public `.vsix` fits the Free License; `THIRD_PARTY_NOTICES.md` ships its
  license text meanwhile.
- **Double recording with both scopes.** A folder that has both the workspace
  and the global hook records every prompt twice (`open/workspace-<session>`
  and `open/global-<session>`), so the panel shows two episodes with
  different ids. The spike keeps both on purpose: question 2 depends on
  seeing which scope fires. Chosen rule for after the spike: the
  global-scope recorder skips when `<cwd>/.kiro/hooks/kiro-shorts-episodes.json`
  exists, so the workspace install wins.
- **Installed recorder copies go stale.** `.kiro/scripts/kiro-shorts-recorder.mjs`
  and `~/.kiro/kiro-shorts/recorder.mjs` are copied once at setup and never
  refreshed, so an extension update with a new episode schema or redaction
  fix does not reach them until setup runs again. Stamp the copy with the
  extension version; on activation, re-copy the workspace recorder when it
  differs from the bundled one and offer (never silently write) the global
  update.
- On Windows, `node:fs` `watch` aborts the whole process (libuv assertion in
  `fs-event.c`) when it is given an 8.3 short path such as
  `C:\Users\ABCDEF~1\...`. Workspace folders from the IDE are long paths, and
  `test/episode-watcher.test.ts` resolves its temp folder with
  `realpathSync.native`. Resolve the watched folder the same way before the
  watcher handles folders from other sources.
- Add a CI assertion that `apps/ide-extension/dist` holds the three bundles
  after `pnpm build`.
- Install warnings from this workflow: `pnpm install` printed "Ignored build
  scripts: @vscode/vsce-sign, keytar" until both were listed in the root
  `pnpm.ignoredBuiltDependencies` and `pnpm install --force` ran once. No
  "Unsupported engine" warnings on Node 24.19.0 (on Node 20.19 the Azure
  packages would have warned before the overrides). pnpm reports four deprecated
  subdependencies from vsce and jsdom. vsce warns that there is no
  `.vscodeignore` or `files` field (harmless, the stage holds only shipped
  files); a `files` field in the shipping manifest would silence it. Vite
  warns that `webview.js` is over 500 kB.
- The watcher covers only folders open at activation; add
  `onDidChangeWorkspaceFolders`.
