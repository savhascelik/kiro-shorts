# Kiro Shorts IDE extension v0.3

Version 0.3.0 fixes story titles and grouping on real workflow data, adds a
channel page that lists every short with filters, badges and back-to-back
playback in a large player, adds two narrator paths for users without Kiro
CLI ("Narrate in Kiro chat" and IDE language models), and replaces the four
static beat views with animated shots: a scene language the narrator can
direct, and a character, set, prop and effect library drawn in code.

Branch `ide-extension-v0-3`, base `76b9f17`. The v0.2 record is
`docs/ide-extension-v0-2.md`.

## Why

After v0.2 the narration was cleaner, but three problems remained. Real
workflow runs still produced titles and stories made of internal step
briefs. The shorts were reachable only one at a time in the side bar, with
no way to see which were new, to browse other windows' shorts, or to play
them in a larger player. Users without Kiro CLI always got the template
narrator. And the reel was still four fixed slides; the request was for
explainer-style animation "drawn in JavaScript", directed by the narrator
when the user allows the extra credits.

## Architecture and data flow

```text
Kiro hook -> recorder.mjs (unchanged in v0.3)
       <folder>/.kiro/episodes/*.episode.json
  -> extension host
       EpisodeWatcher, StoryEngine   (src/host/story/: turn kinds, run links, titles)
       Shorts                        (cache, narration, chatJob/adopt, scripts)
         NarratorService             (Kiro CLI or vscode.lm, then validateAiReply)
         ChatNarration/ChatRequests  (src/host/chat/: clipboard prompt, reply file polling)
         ShortStore                  (<globalStorage>/stories/<storyId>.json, StoredShort v2)
       WatchedStore                  (<globalStorage>/channel/watched.json)
       ChannelController/Panel       (src/host/channel/: entries, filters, editor layout)
       SetupFlow                     (CLI check and vscode.lm check in parallel)
  -> Reels view (feed)  |  Channel panel (kiroShorts.channel, editor area)
       StoryComposition -> AnimatedShot per beat (@kiro-shorts/reel-player)
         + PersonaGlow + KaraokeCaption
       scene scripts checked with @kiro-shorts/scene-script on both sides
```

- One protocol (`src/shared/messages.ts`) serves both webview surfaces; the
  HTML carries `data-surface="feed"` or `"channel"` and `main.tsx` mounts
  `App` or the lazy `ChannelApp` chunk.
- `src/host/view-messages.ts` answers the shared messages (`openStory`,
  `makeShort`, `openFile`, `openChannel`, `openSettings`, `watched`,
  `narrateInChat`) for both surfaces.
- Every posted short carries a scene script: the narrator's when animated
  shorts are on and its scenes were valid, otherwise the deterministic one.

## Story-title fix

Evidence: a read-only study of the recorded `.kiro/episodes/` of the user's
checkout. Three causes turned machine briefs into titles or stories:

1. A `<workflow_edit>` session counted as a workflow start. Because the
   planner step it ran in used `update_workflow` (which matches the
   delegation tool pattern), the grouper opened a second run rooted at the
   planner step, which took the rest of the run and its edit brief as title.
2. "A workflow step sent you a notification" was classed as a user turn in
   the orchestrator session. It opened a session story that the next
   delegating user turn and the converge step joined; the review and land
   steps then each started their own story, because chaining only looked at
   open runs.
3. Titles preferred the `<workflow_prompt>` brief ("Task: ...") over the
   prompt the user typed.

Fix (`turn-kind.ts`, `group-stories.ts`, new `run-links.ts`, `story-card.ts`):
only `<workflow_prompt>` starts a run; `<workflow_edit>` and
`<kiro_shorts_narration>` are machine prompts (an edit still chains into
its run by timing); step notifications join their open run without closing
it; a user turn in the root session that delegates or chains continues its
open run; titles come from the root prompt, then the first user turn, then
the closing notification's workflow name, then "Kiro workflow run". The
template short uses the card title, so both always agree. The template
narrator also stopped opening every short with the same line: hook, work,
code and result lines now have three to four variants per language, picked
by a hash of the story id.

## Channel page

- `kiroShorts.openChannel` ("Kiro Shorts: Open Channel", the play icon in the
  view title, the rail's Open channel button) opens one webview panel
  `kiroShorts.channel` in `ViewColumn.Active` with `retainContextWhenHidden`.
- Entries: this window's live shorts plus every v2 record in the global short
  cache, newest first, at most 100. **This workspace** lists records whose
  folder key belongs to this window; **All windows** lists all, with the
  folder name. A short of another folder plays from its record (storyboard,
  card snapshot, code scene, script) without that folder's git trees.
- Cards: frame 45 of the animated hook shot, the title, and badges Watched or
  New, AI or Template, language, duration, and the folder under All windows.
- Playback: a card plays the filtered grid from that card, Play all from the
  first. A short that ends is marked watched (`watched.json`, also from the
  side feed) and the next starts; after the last one the grid returns.

## Playback and fullscreen findings

Source evidence: VS Code 1.100 `src/vs/workbench/contrib/webview/browser/webviewElement.ts`
sets the webview iframe's `allow` attribute to
`cross-origin-isolated; autoplay; clipboard-read; clipboard-write`. There is
no `fullscreen`, so `requestFullscreen()` inside a webview is expected to be
refused, and Kiro IDE is built on that code.

The player's Fullscreen button therefore works in two steps
(`use-fullscreen.ts`, `editor-layout.ts`): it tries `requestFullscreen()` on
the player stage; when `document.fullscreenEnabled` is false or the call
rejects, the page switches to a theater layout that fills the panel and asks
the host to run `workbench.action.toggleMaximizeEditorGroup` (only when
`commands.getCommands(true)` lists it; the command exists since VS Code
1.84). The host answers with `layout { maximized }`, and leaving fullscreen
restores the group only when the host maximized it.

Result in Kiro IDE: (to be filled from checklist item 4)

## Narrator paths without Kiro CLI

**Narrate in Kiro chat** (`src/host/chat/`). The rail button builds the same
redacted digest and reply contract as the CLI path, wraps the prompt in
`<kiro_shorts_narration>` (so the recorded chat turn is a machine prompt and
never becomes a story), copies it to the clipboard and shows "Narrator prompt
copied. Paste it into Kiro chat; the short updates when Kiro writes
`.kiro/episodes/narrations/<token>.json`." The prompt asks the agent to write
only that JSON file and to read, change or run nothing else. The host keeps
the token for 30 minutes and polls every 3 s while a request is pending; it
reads at most 64 KiB, deletes the file, validates it exactly like a CLI reply
and adopts it only when the story's members did not change. Nothing is
injected into the chat, so the user's normal Kiro flow is untouched.

**IDE models** (`src/host/lm/`). When the setup screen opens in a trusted
window, the host calls `vscode.lm.selectChatModels()` with a 5 s timeout,
in parallel with the Kiro CLI check. The code checks that the API exists
(`unsupported` otherwise), that the call returns within the timeout (`none`
otherwise), and keeps models whose `lm:<id>` value passes `MODEL_ID`, at most
20, with control characters stripped from their labels. Listing models sends
nothing to them. A chosen model gets one request with the justification
"Kiro Shorts narrates a finished story from a redacted digest."; if the model
is gone at narration time the template writes the short with the notice
"The IDE language model is not available, so the template narrator wrote
this short."

vscode.lm finding: the code paths are tested against a fake `vscode.lm`
(supported, failing, empty, hanging and replying models). No agent session
could observe what Kiro IDE answers to `selectChatModels()`, whether it lists
Kiro's own models, or whether it shows a consent dialog for `sendRequest`.
Checklist item 7 records it.

Result in Kiro IDE: (to be filled from checklist item 7)

## Scene language and library

The rules are in `.kiro/steering/scene-language.md`; the package is
`packages/scene-script`.

- `SceneScript v1 = { v: 1, seed, shots }`, exactly one shot per storyboard
  beat. A shot names a set, a camera move, up to 3 cast cues, up to 4 props,
  up to 3 effects and an optional headline, all from fixed vocabulary arrays,
  with integer frames from 0 to 300.
- Numbers on screen come only from story facts named by a prop's `stat`;
  code appears only as the real redacted scene in the `code-window` prop,
  once, in the code beat. Text is limited to labels (24 characters) and
  headlines (40) in a small character set, and must pass secret redaction
  unchanged.
- The validator never throws and fails closed per shot; an invalid shot is
  replaced by its deterministic fallback shot, and a wrong shot count drops
  the scenes altogether.
- The library in `packages/reel-player/src/reels/animated/` draws five sets,
  three characters (the Crypt Keeper with a lantern, the Mad Scientist, the
  Ghost) with ten actions and six expressions, nine props and six effects as
  SVG, coloured from the persona styles, with glow filters, squash and
  stretch, blinking, bobbing, camera moves and seeded particles. Every frame
  is a pure function of (frame, props).
- The extension's `StoryComposition` renders one `AnimatedShot` per beat, the
  title on the hook shot, a breathing persona glow and the karaoke caption.

## Settings and consent

- The setup screen stays the single consent. The model list now has Auto,
  the Kiro CLI models, the IDE models (when found) and No AI.
- "Animated shorts" (`kiroShorts.shorts.animated`, default off, application
  scope) appears when the model is not the template, with: "Directed scenes
  make each AI reply longer, so a short uses more Kiro credits. Still one call
  per story. When off, shorts use built-in scenes."
- Choosing an IDE model and pressing Save is the consent to send the
  redacted digest to it. "Narrate in Kiro chat" needs no setting: the user
  pastes the prompt.
- The rail buttons are 44 px with 22 px icons, and the rail gained Narrate in
  Kiro chat, Open channel and Settings.

## Decisions

1. **"All windows" source: the global short cache.** Every window of the
   extension shares `<globalStorageUri>/stories/`. v0.3 stores each short as a
   v2 record with a card snapshot, the code scene, the script, the folder key
   (first 16 hex chars of the sha256 of the normalized folder path) and the
   folder name. v0.2 bare storyboards still load, but appear only when this
   window knows their story. Reason: the cache already spans windows and holds
   only redacted content; the stream has no trees, storyboards or scenes.
2. **Watched state: a file next to the cache**,
   `<globalStorageUri>/channel/watched.json`, at most 300 ids, tmp + rename,
   not `globalState`. Reason: every window must see the same state, the file
   is re-read on each refresh, and tests run against temp dirs.
3. **Scene schema: visuals only.** One shot per beat; the storyboard keeps
   title, persona, mood, narration, captions, timing and `codeMoment`; the
   script replaces only the beat visuals. It lives in a zero-dependency
   package because the host validator, the webview message guards and the
   reel-player interpreter all need it, and core-parser runtime must stay out
   of the webview.
4. **Chat reply file and token.** `<story folder>/.kiro/episodes/narrations/<token>.json`
   with a 16-hex random token per request, kept in memory for 30 minutes.
   Reason: `.kiro/episodes/` is git-ignored by its own `*` file, the chat
   agent can write inside the workspace, and the unguessable token ties the
   reply to its story and stops a stray file from being adopted.
5. **Version 0.3.0** (`kiro-shorts-0.3.0.vsix`): new protocol messages, stored
   short format, editor panel and scene language on the pre-1.0 line.
6. **Fullscreen: try native, fall back to theater plus maximized group.**
   Reason: the source evidence above; the fallback gives the largest player
   the IDE allows without new permissions.
7. **vscode.lm: checked only on the setup screen in a trusted window**, never
   on activation; models offered as `lm:<id>`; Save is the consent; without
   models the option is hidden and the screen says "No language models found
   in this IDE." Reason: same rule as the CLI check, and no request is made to
   a model the user did not pick.
8. **Animated setting off by default.** On: the same single narrator call also
   returns `scenes`. Off, for template shorts, or when scenes are missing: the
   deterministic script, so every short is animated either way. Reason: the
   extra reply length costs credits, so it needs an explicit choice.

## Privacy

- The extension still makes no network calls of its own. The redacted digest
  leaves the machine only through the user's Kiro CLI, the user's own paste
  into Kiro chat, or the IDE model the user picked.
- The clipboard prompt is built from the same redacted digest as the CLI
  prompt. Chat reply files are read once, capped at 64 KiB and deleted.
- Replies from every path pass the same fail-closed validation. Scene scripts
  are data from a fixed vocabulary; nothing from a reply is executed, and
  scene text must pass secret redaction unchanged.
- The channel's All windows list reads only the extension's own cache of
  redacted shorts; folder names are shown, absolute paths are not.

## Known limits

- Pending "Narrate in Kiro chat" requests live in memory: a window reload
  drops them, and a reply written after that is never adopted. A request
  also expires after 30 minutes, and only the window that copied the prompt
  can adopt it.
- An IDE model may show a consent dialog on its first request. A background
  narration on story completion may then wait on the dialog or fail and fall
  back to the template.
- Native fullscreen is likely unavailable in Kiro IDE (see the findings); the
  theater layout with a maximized editor group is the expected result.
- Stat labels on the animated props are English in every narration language.
- v0.2 cached shorts have no card snapshot, so they appear under All windows
  only in a window that knows their story.

## Manual Kiro IDE checklist

Run these in Kiro IDE with the packaged
`dist/ide-extension/kiro-shorts-0.3.0.vsix`. Record each result here.

1. **Channel grid and filters.** With a few shorts in this folder and one in
   another window, run "Kiro Shorts: Open Channel". The grid shows
   thumbnails of the animated hook shot. This workspace lists only this
   folder's shorts; All windows adds the other folder's short with its name.
2. **Badges and watched state.** New shorts show New; play one to its end in
   the side feed and in the channel; both show Watched after a refresh, also
   in a second Kiro window. AI, Template, language and duration badges match.
3. **Play all in the large player.** Play all plays the filtered grid from the
   first; each short starts the next when it ends; Previous, Next and Back to
   grid work.
4. **Fullscreen.** Press Fullscreen in the player. Record whether native
   fullscreen opens or the theater layout with a maximized editor group
   appears, and that Exit fullscreen restores the layout. Copy the result to
   "Result in Kiro IDE" in the fullscreen section.
5. **Bigger rail with channel and settings buttons.** In the side feed the
   rail buttons are large and readable; Open channel opens the channel page,
   Settings opens the setup screen. Inside the channel there is no Open
   channel button.
6. **Narrate in Kiro chat round trip.** On a story, press Narrate in Kiro
   chat, paste the clipboard into Kiro chat and send. Kiro writes
   `.kiro/episodes/narrations/<token>.json`; within a few seconds the file is
   gone and the short is replaced by an AI short with the "Kiro chat narrated
   the short" message. The chat turn does not appear as a story.
7. **vscode.lm check.** Open the settings in a trusted window. Record the
   language model line ("1 language model in this IDE can narrate.", "No
   language models found in this IDE." or "This IDE has no language model
   API.") and, if models are listed, pick one, Save, Make short, and record
   whether a consent dialog appears and an AI short arrives. Copy the result
   to "Result in Kiro IDE" in the narrator section.
8. **An animated AI short.** Turn on Animated shorts, Save, and make a short
   with Kiro CLI (or the chat path). The short's shots differ from the
   built-in scenes (other sets, props or headlines) and the code beat shows
   the real changed code.
9. **The deterministic animated fallback.** With Animated shorts off, or with
   No AI, a short still plays animated scenes: the narrator enters on the
   hook, a file stack and counter on the work beat, the code window on the
   code beat, and a test tube or tombstone result. Opening the same short
   twice shows the same scenes.

## Follow-ups

- Update `.kiro/steering/lessons-learned.md` in the user's checkout with the
  v0.3 lessons (the real-data grouping causes, the webview fullscreen limit,
  the vscode.lm result from checklist item 7). This branch must not touch it
  or the other excluded paths.
- Fill in the two "Result in Kiro IDE" lines from the checklist.
- Localize the stat labels of the animated props.
- Persist pending chat requests across reloads if the checklist shows that
  users reload before Kiro answers.
