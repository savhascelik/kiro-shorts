---
inclusion: always
---

# Lessons learned

Mistakes and surprises from earlier sessions on this repository, recorded so
they are not repeated. Each rule names what happened. Add to this file when a
new lesson comes up, and keep it under 250 lines.

## Working with the user

- The user writes in Turkish. Answer in Turkish. Files committed to the
  repository (code, steering, specs, the spike report) stay in English.
- `docs/ide-extension-plan.md` and `docs/kiro-hooks-episodes.md` are the user's
  personal notes, reused for other projects (Kiro Live Messenger, Kiro Boss).
  They are git-ignored on purpose. Never stage them, never link to them from
  committed files, and edit them only when the user asks.
- The IDE extension is the product. Without it the project is dropped, and the
  follow-up projects depend on the same in-IDE base. Prefer work that moves
  the extension experience forward over side features.
- When a friend's or another AI's text is pasted in, check each claim against
  the official docs before building on it, and say which claims hold. Example:
  a pasted plan said Kiro Powers ship `hooks/`; the Powers docs list only
  `plugin.json`, `skills/`, and `mcp.json`.

## Kiro hooks

The detailed contract for the recorder is in `ide-extension.md`. These are
the observed facts behind it (Kiro IDE, 2026-11-30):

- The docs can be wrong for the IDE, so verify with a probe before relying on a
  field. The docs say `UserPromptSubmit` sets `USER_PROMPT`; in the IDE it is
  unset, and the prompt arrives in the STDIN field `prompt`.
- `Stop` carries only `session_id`, `hook_event_name`, `cwd`: no final
  assistant message.
- `session_id` is stable for every event of one chat session.
- A new `.kiro/hooks/*.json` file is picked up by the running session within
  seconds. Adding a hook changes the user's live session, so ask first.
- Edits made through a shell command fire `PostToolUse` but no `PostFile*`
  event. The working-tree diff is the source of truth for what changed.
- `SubagentStop` does not exist in the IDE. `.kiro/hooks/reel-director-finalize.json`
  uses it, so it never runs in the IDE; run `showcase:finalize` by hand there.
- Never put slow work in a hook. That finalize hook runs `pnpm build` plus
  Kokoro with a 900 s timeout; moved to `Stop` as-is, it would freeze every
  chat turn. Hooks only record (measured about 70 ms per tool event and about
  250 ms for `Stop` with a snapshot); rendering and voice run elsewhere.
- Kiro IDE does load global hooks from `~/.kiro/hooks/` (observed
  2026-12-01: a global-scope `UserPromptSubmit` and `PostToolUse` arrived in a
  running IDE session). The IDE 1.0 hooks page documents the shared v1 format
  and global hooks for every surface; earlier we misread it as CLI-only. A
  global install records every Kiro window without adding files to
  repositories.
- Hooks also fire in workflow-step and subagent sessions, and workflow
  notifications to the orchestrator arrive as `UserPromptSubmit` prompts. In
  v0.1 the episode list filled up with internal step briefs ("Review the whole
  branch diff...", "A workflow you launched..."). A user-facing feed must group
  or filter these sessions, never list them as the user's prompts.
- Never show a raw prompt as reel content: prompts can be long briefs with
  absolute paths. Show a short title or summary and workspace-relative paths.
- Run Spike Checks reports only events that arrived before it ran. Send a
  prompt after an install, then run the checks, before calling a result "no".
- A temporary probe hook (`.kiro/hooks/episode-probe.json`,
  `.kiro/scripts/episode-probe.mjs`) exists and is disabled with
  `"enabled": false`. Re-enable it only to answer a new payload question.

## Kiro CLI

- `kiro-cli whoami --format json` in 2.27 prints top-level
  `accountType`, `provider` and `email`, not an `account` object. v0.2 looked
  only for `account`, so a signed-in user was reported as signed out and
  every short fell back to the template narrator. Check real CLI output
  before coding against a guessed shape.
- `kiro-cli chat --list-models` starts a browser login when signed out. Run
  it only after `whoami` reports an account.
- Verify that a feature works end to end by looking at its output: the
  short cache (`%APPDATA%\Kiro\User\globalStorage\savhascelik.kiro-shorts\stories`)
  shows `source` and `fallbackReason` for every short.

## Windows and PowerShell

- Windows PowerShell 5.1 `Get-Content` reads UTF-8 as the ANSI code page, so
  Turkish text looks garbled. Pass `-Encoding UTF8`, or read the file with
  Node, before concluding that data is corrupt.
- Running the Kokoro voice step (`node packages/narrator-voice/dist/cli.js finalize`)
  directly in the agent shell ended the shell with exit code -1 and no output.
  Run native-heavy tools with
  `Start-Process node -ArgumentList ... -NoNewWindow -Wait -PassThru` and
  redirect stdout and stderr to files.
- The shell permission checker rejects one-liners with nested escaped quotes,
  such as `node -e "...'\"...'..."`. Write a small script file or use
  PowerShell cmdlets instead.
- `node:fs` `watch` aborts the process when given an 8.3 short path such as
  `C:\Users\ABCDEF~1\...`. Resolve paths with `realpathSync.native` first.
- `git worktree remove` can leave a partly deleted folder behind when
  `node_modules` is large. Confirm the worktree is unregistered and its branch
  merged before deleting the leftover folder.

## Licenses

Check transitive licenses before anything is bundled into a shipped artifact
(the web bundle or the `.vsix`), not only the direct dependency:

- `kokoro-js` and `phonemizer` are Apache-2.0, but phonemizer embeds eSpeak NG,
  which is GPL-3.0. Kokoro stays in the private Node tool for that reason.
- Piper's maintained repository (`OHF-Voice/piper1-gpl`) is GPL-3.0 since 2025.
- `@remotion/player` and `remotion` use the Remotion License, not MIT. For
  that reason v0.1 replaced them with the own MIT `@kiro-shorts/reel-player`.
  Do not add Remotion back.
- Candidate MIT voice path for the browser: HeadTTS (Kokoro without eSpeak),
  not yet evaluated in code.

## Browser voice

- The Kiro webview on this machine lists four local voices, and the first is
  "Microsoft Tolga - Turkish". Picking the first voice made an English
  sentence sound poor. Always pick the voice by the text's language
  (`voice.lang`), for example `en-US` for English narration, and use only
  voices with `localService === true`.

## Reel content quality

A developer review of the narrated showcase found these problems. Do not
repeat them in new reel kinds:

- One commit was split into ten reels with the same title. One change set
  should be one reel.
- New files were shown as "empty, then the first 28 lines", which is usually
  the header comment. Show the lines that matter.
- Spec-to-code reels showed code unrelated to the spec (two specs pointed at
  `App.tsx`, two at the same plugin file). A spec reel must show code that
  implements that spec, or say that no link was found.
- A "bugfix story" without a bug, and narration that says what changed but
  not why, ending every line with the same catchphrase.
- The repository has only a few commits, so commit-based stories are coarse.
  Prompt episodes recorded by hooks are the raw source, not the reel unit.
- v0.1 user test: one reel per prompt, a prompt slide, a changes slide and a
  plain text-to-speech readout was boring. Watching a prompt you typed five
  seconds ago tells you nothing new. A reel must recap work the user did not
  watch or wants to share, with character narration.
- The "no gradients, no emoji, theme colours only" rule is for the panel
  chrome. v0.1 also stripped colour and glow from the reel canvas, which left
  the video lifeless. The reel is content and may carry persona styling.

## Repository hygiene with workflows

- The user's checkout often has uncommitted work. A worktree branch must not
  touch those paths, and it lands with `git merge --ff-only`.
- Generated files (`.vsix`, build output, workflow scratch under `dist/`)
  are never committed.
