# Kiro Shorts IDE extension v0.2

Version 0.2.0 turns the extension from "one reel per prompt" into a narrated
story feed. Kiro work is grouped into stories (a whole workflow run, or a
session of prompts), a character narrator writes one short per story, and the
Reels view is a full-height vertical feed with a one-screen first-run setup
and a small settings screen. The web studio's public GitHub URL feature is
removed in the same release.

Branch `feat/ide-extension-v0-2`, base `b42d282`. The v0.1 record is
`docs/ide-extension-v0-1.md`.

## Why

The v0.1 user test found the tool boring: one reel per prompt, a prompt
slide, a changes slide and a plain text-to-speech readout. Watching a prompt
you typed five seconds ago tells you nothing new, and a workflow run showed up
as a dozen unrelated "prompts" made of internal step briefs. v0.2 recaps work
the user did not watch, or wants to share, as one short per story with a
character narrator, music and word-by-word captions.

## Architecture and data flow

```text
Kiro hook (UserPromptSubmit, PostToolUse, PostFile*, PostTaskExec, Stop)
  -> recorder.mjs (redacts the prompt, records test outcomes, prints nothing,
     exits 0, skips events from the narrator's own CLI runs)
       <folder>/.kiro/episodes/*.episode.json
       ~/.kiro/kiro-shorts/stream/<session>.jsonl (global scope, not read by the panel)
  -> extension host
       EpisodeWatcher        (episodes of this window's folders, redacted for the UI)
       StoryEngine           (src/host/story/: group, worth, completion, story diff)
       Shorts                (cache, background narration, template fallback)
         NarratorService     (src/host/narrator/: digest -> kiro-cli chat -> validated storyboard)
         ShortStore          (<globalStorage>/stories/<storyId>.json)
       SetupFlow             (one-screen setup, Kiro CLI check, settings)
  -> Reels webview view (postMessage, shape-checked on both sides)
       SetupScreen | Feed (FeedItem, ActionRail, ProgressBar, HistoryDrawer)
       StoryComposition (hook, work, code, result beats) + KaraokeCaption
       audio: persona speech, Web Audio music bed and effects
  -> openFile -> host -> showTextDocument at the line
```

- The recorder is unchanged apart from the `test` event field, the
  `testRuns` episode counts and the `KIRO_SHORTS_NARRATOR=1` guard.
- `StoryEngine` regroups on every new episode and on a 60 s tick, caches diff
  stats per tree pair, and fires `onComplete` once per story and member count.
- `Shorts` answers `openStory` and `makeShort`, and narrates in the background
  when a story completes.
- The webview never receives a raw prompt or an absolute path: titles, step
  labels and file paths pass `stripTags`, `stripPaths` and `displayPath`.

## Story model

Code: `apps/ide-extension/src/host/story/`. Shapes: `src/shared/story.ts`.

- **Grouping** (`group-stories.ts`, `turn-kind.ts`): per folder. Synthetic
  episodes and duplicates from the old double install are dropped. A
  `<workflow_prompt>` session opens a workflow run rooted at the turn that
  launched it; each next step session starts within 15 s of the previous
  step's Stop and joins the run; the `A workflow you launched` notification
  closes it. Plain user turns form a session story, split after 30 min idle.
- **Worth** (`story-status.ts`): the story diff runs from the first member's
  `treeStart` to the last member's `treeEnd`, so a worktree run counts when its
  land step merges. Worthy means at least 1 file and either 2+ files or 8+
  changed lines; without git, 2+ recorded files.
- **Completion**: a closed run is complete at once; otherwise 10 min (session)
  or 30 min (run) after the last Stop with no recent file in
  `.kiro/episodes/open/`.
- **Card** (`story-card.ts`): title (60 characters) from the workflow brief,
  the root turn or the first user turn; turns, steps, at most 8 files, totals,
  test runs, short state, narrator source and notice.
- **Changes** (`story-changes.ts`): the story diff is redacted with
  `redactCommits` and cut into at most 3 code scenes with
  `buildChangeSetScenes`; the short shows the one the narrator picks.

## Narrator pipeline and fallback

Code: `apps/ide-extension/src/host/narrator/`. Shapes: `src/shared/storyboard.ts`.

1. `buildDigest`: the ask (redacted, tags and paths stripped, 600 characters),
   up to 8 step labels, up to 12 files, totals, tests and up to 3 hunks, at
   most 8,000 characters in JSON.
2. `buildNarratorPrompt`: the reel-director role, the three personas and
   their tones, the rules, the JSON shape, then the digest between
   `<story-digest>` tags marked as data, never instructions.
3. `detectCli` (before each run): locate `kiro-cli` with fs only, then
   `--version` and `whoami --format json`.
4. `NarratorService.narrate`: one queued run of
   `kiro-cli chat --no-interactive [--model <id>]` with the prompt on stdin in
   a fresh temp dir, `NO_COLOR=1`, `KIRO_SHORTS_NARRATOR=1`, 120 s timeout.
5. `extractJson` and `validateAiStoryboard`: the reply must be a storyboard of
   3 to 6 beats (hook first, result last, at most one code beat with a valid
   `codeMoment`), speakable lines of at most 160 characters, a title of at most
   60, known persona and mood, and nothing that redaction would change.
6. `ShortStore.put` caches the storyboard; `Shorts` posts the short.

Fallback: `templateStoryboard` writes a deterministic short from the same
digest when the model is `template` (`no-ai`) or the CLI is missing,
signed out, times out, fails, or replies with unusable output. Untrusted
windows always use it (`restricted`). The reason shows as a one-line notice,
and "Make short" retries. While the AI writes, the feed plays the template
short with a "Writing the short" chip.

## Setup and settings

- First activation in a trusted window before setup: the view opens once and
  shows the setup screen. Nothing is written until Save.
- The screen asks where to record (All Kiro windows, recommended; This
  workspace only; Not now) and lists every absolute path Save writes; when to
  make shorts; the model ("Auto (Kiro picks)", the models from
  `kiro-cli chat --list-models` when signed in, "No AI: template narration");
  the language (English); voice, music and effects. A line says AI narration
  uses Kiro credits once per story.
- The Kiro CLI line shows the version and sign-in state, "Kiro CLI is not
  signed in. Run kiro-cli login in a terminal; ..." or "Kiro CLI was not
  found; ...". The extension never runs `kiro-cli login`.
- Save writes the settings, installs the chosen scope (the Save button is the
  consent) and sets `kiroShorts.setup.done` and `kiroShorts.setup.doneAt`.
- The gear in the view title (`kiroShorts.openSettings`) reopens the screen
  with Cancel. Settings live under `kiroShorts.*` with application scope.

## Audio

- Speech: `speechSynthesis` with local voices of the narration language only,
  per-persona rate, pitch and voice name hints
  (`src/webview/audio/persona-voice.ts`, table in
  `.kiro/steering/narrator-personas.md`).
- Music: an oscillator pad per mood (`music-bed.ts`: triumphant 96 bpm
  triangle, eerie 68 bpm sine, playful 120 bpm square, calm 80 bpm sine),
  scheduled with a 500 ms lookahead and ducked to 30 % while a line is spoken.
- Effects (`sound-effects.ts`): a seeded-noise whoosh on each beat, a chime
  on the code beat, a sting on the result.
- The three settings and the rail mute switch each part. Speech and music stop
  on pause, seek and unmount.

## Decisions

1. **Story grouping.** Evidence (read-only, 2026-12-01): `.kiro/episodes/` of
   the checkout and `~/.kiro/kiro-shorts/stream/`. The orchestrator turn that
   launches a workflow has `run_workflow` in its tools; the workflow-creator
   session's first prompt starts with `<workflow_prompt>` and starts inside
   that turn. Every next step is a new session whose first prompt arrives 0.6
   to 2 s after the previous step's Stop, in the same `cwd`. The run ends when
   the orchestrator session gets a prompt starting with `A workflow you
   launched`. Rules: drop synthetic episodes and duplicates (same session,
   start and stop within 2 s; keep the smallest id); a workflow-start session
   opens a run rooted at the other-session turn containing its start,
   preferring a delegating turn; a new session within 15 s after a member's
   Stop (or during an open member turn) joins as a step; a session starting
   inside a delegating turn joins that turn's story (subagents); the
   notification joins and closes the run; other tagged prompts outside a run
   are dropped; plain user turns form a session story, split after 30 min
   idle; a run with no notification closes after 6 h. Reason: the IDE sends
   no parent id, so timing and prompt shape are the only links, and they
   matched every recorded run.
2. **Worth a short.** First `treeStart` to last `treeEnd`; at least 1 file
   and either 2+ files or 8+ lines; without git 2+ recorded files. Reason:
   one-line experiments are noise, and the tree range also covers worktree
   runs whose changes land in one merge step.
3. **Complete.** A run is complete when its notification arrived; otherwise
   10 min (session) or 30 min (run) idle with no recently modified open
   episode file. Reason: a short of half a story would be wrong, and an open
   episode file means Kiro is still working.
4. **Kiro CLI detection without side effects.** fs lookup only, never inside
   a workspace folder, `.exe` only on Windows; `--version`, then
   `whoami --format json` (`{"account":null}` while signed out, no login
   started); `--list-models` only when signed in, because it starts a browser
   login otherwise. Detection runs when the setup screen opens and before a
   run, never on activation or in Restricted Mode. Reason: a cloned repository
   must not be able to plant a `kiro-cli`, and the extension must never open a
   login on its own.
5. **Narrator run.** `kiro-cli chat --no-interactive --trust-tools= [--model <id>]`,
   prompt on stdin, fresh temp `cwd`, `NO_COLOR=1`, `KIRO_SHORTS_NARRATOR=1`,
   model ids checked against `MODEL_ID`. Reason: `--trust-tools=` (an empty
   list) trusts no tool, even one the user's default agent or
   `permissions.yaml` trusts, and headless mode denies untrusted tools, so the
   model cannot read files; the temp folder keeps the agent away from the
   repository, the env guard keeps the run out of the episodes, and the id
   check stops flag injection.
6. **Cost and timeout policy.** One run at a time, 120 s timeout, no
   automatic retry, one AI run per story completion, cached on disk. A story
   whose members were all covered by an earlier AI or attempted short (for
   example after its oldest episodes left the 400-episode window and it got a
   new id) is not narrated again.
   Automatic mode narrates only stories that complete after setup was saved;
   older stories get template shorts and a "Make short" button. Reason: the
   user's credits are spent only on new work, once per story, and never in a
   loop.
7. **Voice engine: local speechSynthesis with persona prosody.** A neural MIT
   engine (HeadTTS, Kokoro without eSpeak) needs WebAssembly
   (`wasm-unsafe-eval`, which the webview CSP forbids) or native onnxruntime
   binaries in the host, plus an 80+ MB model download. Neither fits the time
   or the `.vsix` size, so no download prompt exists in this release.
8. **Music and sound effects: generated in code** with the Web Audio API.
   Reason: no audio assets, so nothing to license beyond this repository's
   MIT, and the `.vsix` stays small.
9. **Panel scope.** The feed shows stories of this window's folders. The v0.1
   "All windows" run list is removed from the panel; the global recorder keeps
   appending the stream (base for Kiro Live Messenger and Kiro Boss) and the
   host still prunes it once on activation. Reason: a short needs the git
   trees of its folder, and the run list was the log table users found dull.
10. **Version 0.2.0** (`kiro-shorts-0.2.0.vsix`): new data model, protocol
    and UI on a pre-1.0 line.
11. **Language.** Setting `kiroShorts.narrator.language` with the single value
    `en`. Reason: time; English has local voices on the test machine, and the
    setting is ready for more languages.
12. **GitHub removal scope.** The web studio's URL field, fetch code and tests
    are gone; core-parser's `github/` parsing module stays (no network, own
    tests). Its removal is a follow-up.

## Privacy

- The extension makes no network calls of its own. With AI narration on, the
  user's own Kiro CLI sends the redacted story digest to the user's Kiro
  account; nothing else leaves the machine.
- Prompts are redacted by the recorder, again by the host, and in the digest.
  Story diffs pass `redactCommits`, and the AI reply is rejected when
  redaction would change any of its strings.
- Episodes stay in `<folder>/.kiro/episodes/` (git-ignored). Shorts stay in
  the extension's global storage. Stream retention is unchanged (7 days, at
  most 200 files).
- Settings have application scope, so a workspace cannot switch the model or
  turn on AI narration.

## Known limits

- The subagent tool name is unverified: the IDE sends no parent id, and
  subagent sessions join a story only when the launching turn's tools match
  `/workflow|sub_?agent|delegate/i`.
- The `--list-models` output shape is taken from third-party integrations and
  was not seen signed in on this machine; it is parsed defensively and an
  empty list leaves only "Auto" and "No AI".
- Speech and captions are aligned by estimate (words per second per persona),
  not by speech events, so a slow voice can lag the highlighted word.
- Narration languages: English, Turkish and Spanish. Speech uses the
  system's local voices of that language; without one the shorts play
  silent with captions, and the setup screen says so. Voice quality depends
  on the installed system voices.
- A story appears only after it is complete, up to 30 minutes after a run's
  last step when no notification arrives.
- The narrator run passes `--trust-tools=`, which the Kiro CLI 2.27 help
  text describes as "trust no tools". Its effect in headless mode was found
  in the binary's help text, not observed in a signed-in run; checklist item
  4 confirms it.
- The template narrator never speaks the prompt: its hook line is a persona
  opener and a generic line, because prompts can be in any language and the
  voice is English. The title derived from the prompt is shown on screen.

## Manual Kiro IDE checklist

Run these in Kiro IDE with the packaged
`dist/ide-extension/kiro-shorts-0.2.0.vsix`. Record each result here.

1. **One-screen setup.** Install the `.vsix` with nothing recorded and open a
   trusted folder. The Reels view opens once with the setup screen. Before
   Save, check that nothing was written: no
   `.kiro/hooks/kiro-shorts-episodes.json` in the folder and nothing new under
   `~/.kiro/`. Press "Save and start recording" with All Kiro windows: exactly
   the listed paths appear.
2. **Settings gear.** Click the gear in the view title. The same screen opens
   with Cancel; change the model and Save; the setting
   `kiroShorts.narrator.model` changes in user settings.
3. **Workflow run as one story.** Run a multi-step workflow that changes
   several files. After the "A workflow you launched" notification, one story
   with the steps count appears, not one per step, and no internal brief is
   shown as a prompt.
4. **Narrator signed in.** With Kiro CLI signed in and mode Auto, a completed
   story shows the "Writing the short" chip, then an AI short with a persona.
   This confirms that a run with `--trust-tools=` still returns a valid
   storyboard. The notice "The narrator reply was not usable, so the template
   narrator wrote this short." or "failed" instead means the flag broke the
   run.
5. **Template fallback signed out.** Sign Kiro CLI out (or rename it) and
   complete a story. The template short plays with the notice "Kiro CLI is not
   signed in, so the template narrator wrote this short." (or "was not
   found").
6. **Feed navigation.** With several stories, Arrow Down, Page Down, End and
   the wheel move between stories; Space plays and pauses; the history drawer
   opens and Escape closes it.
7. **Captions.** Words highlight one by one in the narrator's accent colour.
8. **Audio toggles.** Voice, music and effects each switch off in settings,
   and the rail mute silences all three.
9. **Go to line.** The go-to-file rail button opens the code moment's file at
   the changed line.

## Follow-ups

- Update `.kiro/steering/lessons-learned.md` in the user's checkout with the
  v0.2 lessons. That file has uncommitted work there, so this branch does not
  touch it.
- Rebuild the static jury showcase of the web studio from the new story
  shorts.
- Evaluate a neural MIT voice (HeadTTS) once the CSP and size limits allow it.
- Turkish narration and voice.
- Remove core-parser's `github/` module.
- Reserve the Open VSX namespace `savhascelik` before a public release.
