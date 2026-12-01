# Kiro Shorts IDE extension v0.4

Version 0.4.0 fixes the findings of the user's v0.3.0 test in Kiro IDE (the
channel wheel, real fullscreen, a sign for new shorts, one player at a time,
AI titles on cards, readable numbers in scenes, natural Turkish speech),
adds star and delete with undo to the channel and a channel location
setting, and makes animated shorts vary: a director's guide in the
narrator prompt, a larger scene catalogue, seeded per-story variation and
one scene repair round. It also fixes the nine review findings of v0.3.

Branch `ide-extension-hackathon-polish`, base `7ccfca7`. The v0.3 record is
`docs/ide-extension-v0-3.md`.

## Why

The user tested v0.3.0 in Kiro IDE for the Kiroween submission. Play all in
the channel ignored the mouse wheel, Fullscreen only filled the tab, a new
short left no visible trace in the Reels view, the side view and the channel
could play at the same time, cards showed the raw prompt while the poster
showed the better AI title, a tombstone showed a bare "8677", and the
Turkish system voice sounded broken. The user also asked for a way to keep
and remove shorts, and for animated shorts that do not repeat the same
scenes: a model should direct them from a guide, never by running code.

## User findings and fixes

1. **Wheel in Play all.** Root cause: `ChannelPlayer.tsx` had a keyboard
   handler but no wheel handler. Fix: the stage handles `wheel` with the
   feed's 400 ms lock (`WHEEL_LOCK_MS` from `Feed.tsx`); down plays the next
   short, up the previous one.
2. **Fullscreen only inside the tab.** Root cause: a webview iframe has no
   `fullscreen` permission (evidence below), so `requestFullscreen()` is
   refused and v0.3 fell back to a theater layout plus a blind
   `toggleMaximizeEditorGroup`. Fix: the theater layout now asks the host
   for Zen mode (`editor-layout.ts`), which makes the window fullscreen and
   hides the side bar, panel and status bar. With more than one editor
   group the channel's group is also maximized. Exit undoes the maximize,
   then runs `exitZenMode`. Messages were renamed to `fullscreen { on }` and
   `layout { fullscreen }`.
3. **No sign of a new short.** Root cause: `ReelsController` counted new
   shorts only in the status bar, and only while the view was hidden; the
   view had no badge and the feed no cue. Fix: the Reels view gets a badge
   ("N new short(s)") while hidden, the status bar keeps `Shorts +N`, and
   the host always posts `newShort { id }`. The feed shows a "New short:
   <title>" cue at the top (plus "and N more") until the user opens it,
   reaches it or dismisses it. Opening the view clears the badge and count.
4. **Two players at once.** Root cause: nothing coordinated the two
   webviews. Fix: `ShortPlayer` posts `playing` when it starts (also after
   autoplay); the host sends `pause` to the other surface. A short that
   starts while its surface is hidden (a background feed autoplaying a new
   story) pauses itself instead: the webview checks
   `document.visibilityState`, and the host pauses the sender when its view
   or panel is not visible.
5. **Raw prompt as card title.** Root cause: cards took `titleOf(story)`
   (the prompt), the poster `storyboard.title`. Fix: `ShortInfo.title`
   carries the stored storyboard title, cards and channel entries use it
   whenever a short exists, and v0.3 snapshots are retitled from their
   storyboard.
6. **A bare "8677".** Root cause: stat props drew the number with an
   English stat label, or the cue label alone ("Merge"), and no unit. Fix:
   every stat prop draws the grouped number (`formatCount`: `8,677` in
   English, `8.677` in Turkish and Spanish) with its unit in the short's
   language under it ("lines added", "satır eklendi", "líneas añadidas",
   singular for 1) and the cue label in the pill below.
7. **Broken Turkish voice.** Root cause: persona pitches 0.6 and 1.35 (and
   1.15) distort system voices such as Microsoft Tolga. Fix: pitches are
   0.95, 1.05 and 1.0; personas differ by rate, a lead pause and gaps
   between sentences (`speakLine` speaks sentence by sentence), and every
   beat grows by the persona's pause frames.

## New features

8. **Star.** A star toggle in the action rail (side feed and channel player)
   and on every channel card; a **Starred** filter lists the starred shorts
   of every window with their folder. Stored in `channel/starred.json`.
9. **Delete with Undo.** Delete on a channel card or in the channel player's
   bar removes only the cached short `<globalStorageUri>/stories/<id>.json`
   and marks the story hidden in `channel/hidden.json`. Code, episodes and
   every workspace file stay untouched. A hidden story leaves the feed and
   the channel and is never narrated again, so it spends no credits. A
   short that was still being written when its story was deleted is
   dropped when the narrator returns, so the cache stays empty; a late
   "Narrate in Kiro chat" reply for a hidden story is not adopted either
   (the "story changed" warning shows). Instead of a modal, a "Short deleted." notice with Undo shows for 6 s;
   the host keeps the removed file text for 60 s. Deleting the playing
   short plays the next one.
10. **Channel location.** `kiroShorts.channel.location`: `editor` (default,
    an editor tab in the active group) or `beside` (beside the active
    editor), also on the setup screen as "Channel page opens". There is one
    panel; an open panel is revealed where it is.
11. **Varied animated shorts.** The narrator prompt carries a 13-line
    director's guide (sets per mood, camera rhythm, how personas share the
    stage, openings, endings, variety rules). The catalogue grew to 8 sets,
    10 camera moves, 13 actions, 6 entrances, 12 props and 9 effects, with
    `flash` and `iris` as transitions. The deterministic fallback varies per
    story from the seed and never repeats a set in neighbouring shots. When
    the narrator's scenes fail validation, the validator's issues go back
    to the same model once for corrected scenes; whatever is still invalid
    uses the fallback shot.

## Kiro IDE fullscreen evidence

Checked in the installed Kiro IDE (`%LOCALAPPDATA%\Programs\Kiro`, product
`vsCodeVersion` 1.145.0):

- The webview iframe's `allow` list is `cross-origin-isolated; autoplay;
  local-network-access; clipboard-read; clipboard-write`. There is no
  `fullscreen`, so a webview cannot go fullscreen by itself.
- `workbench.desktop.main.js` contains `workbench.action.toggleZenMode`,
  `workbench.action.exitZenMode` (registered with a `when: inZenMode`
  handler, so it does nothing outside Zen mode),
  `workbench.action.toggleFullScreen` and
  `workbench.action.toggleMaximizeEditorGroup`.
- Each command runs only when `commands.getCommands(true)` lists it.

Result in Kiro IDE: (to be filled from checklist item 2)

## Decisions

1. **Alternative channel location: `beside`** (`ViewColumn.Beside`). Reason:
   the same `WebviewPanel` code path and lifecycle. The bottom panel area
   would need a second `WebviewViewProvider` in a panel container, and a
   9:16 player in the short bottom panel is cramped. A changed setting
   applies the next time the panel is created.
2. **Star and hidden state: two files next to `watched.json`**
   (`channel/starred.json` at most 300 ids, `channel/hidden.json` at most
   1000), same `{ v: 1, ids: { <storyId>: <ms> } }` shape, through one
   `MarkStore` class that `WatchedStore` extends. Reason: `watched.json` v1
   stays valid without migration; hidden ids need a larger cap and must
   never be pruned with watched marks; every window sees the same state
   because the files are re-read on each call.
3. **One repair round at most.** So a story costs at most two calls. It runs
   only when animated shorts are on, the first reply's storyboard is valid,
   and its scenes are missing, have the wrong count or contain an invalid
   shot; on the same backend (Kiro CLI in a fresh temp dir, or the chosen
   IDE model); never for the template, for "Narrate in Kiro chat" or in
   Restricted Mode; never retried. A failed repair keeps the valid first
   shots and the storyboard is never changed. Reason: one round fixes most
   vocabulary slips while the cost stays bounded and stated on the setup
   screen.
4. **Version 0.4.0** (`kiro-shorts-0.4.0.vsix`). Reason: new protocol
   messages, a new setting, two new store files and new scene vocabulary
   (still schema v1) on the pre-1.0 line.
5. **Fullscreen = Zen mode** (plus the group maximize with several groups).
   Reason: the evidence above; Zen mode goes window-fullscreen by default
   and restores the side bar, panel and status bar on exit. `exitZenMode`
   is idempotent, so a user who left Zen mode with Escape is safe.
6. **Messages renamed:** `maximize { on }` became `fullscreen { on }`,
   `layout { maximized }` became `layout { fullscreen }`. Reason: the host
   no longer only maximizes.
7. **Code beat rule.** Reply checks (`validateShots` with `requireCode:
   true`) require exactly one `code-window` in the code beat's shot;
   `isSceneScript` (message and store guards) keeps "at most one". Reason:
   a directed code shot without the real code hid the code moment, while
   v0.3 stored scripts must still load.
8. **Transitions are effect kinds** (`flash`, `iris`, at `from: 0`). Reason:
   the shot keys stay exact and v1 scripts stay valid.
9. **Delete removes only the cache file and hides the story.** Undo keeps
   the file text in host memory for 60 s; the notice lasts 6 s. Reason: the
   extension never touches user code or episodes, and a hidden mark is what
   keeps automatic mode from narrating the story again.
10. **Demo mode is not part of this version.** The user asked for it in the
    last message; it was not in this workflow's brief and is scheduled
    separately.

## Privacy

- No new network path. The extension still makes no network calls of its
  own; content leaves the machine only through the user's Kiro CLI, the
  user's paste into Kiro chat, or the IDE model the user picked.
- The repair prompt carries no story digest: only the beat kinds, the
  storyboard's persona and mood, the test counts, the scene rules, the
  director's guide, the validator issues and the previous scenes
  (cut to 6,000 characters and left out when secret redaction would change
  them).
- Delete touches only the extension's global short cache and its
  `channel/` mark files.
- Cached records get a second redaction pass when they are read
  (`stored-redaction.ts`); a record that fails it is not shown.

## Review findings of v0.3

1. **Blind group maximize for fullscreen.** Fixed with Zen mode and a
   maximize only with more than one group, undone in reverse order.
2. **Chat reply in multi-root workspaces, silent expiry.** The prompt names
   the workspace folder; the host looks in the story's root first, then in
   every other root. An expired request shows "The Kiro chat request for
   "<title>" expired after 30 minutes, so the short was not changed." once.
3. **A directed code shot could leave out the code window.** Reply checks
   now require it (decision 7).
4. **The rail was 422 px tall with eight buttons.** Open channel and
   Settings moved to the top bar as 28 px buttons; the rail has at most
   seven buttons and becomes compact (34 px) when the fitted player is
   shorter than 560 px, which also covers a narrow, tall side bar.
5. **Rail buttons acted on other windows' shorts.** Channel entries carry
   `local`; for another window's short the rail hides Go to file,
   Make/Rewrite short and Narrate in Kiro chat.
6. **Cache records were trusted when read.** `isCleanRecord` checks every
   text of a v2 record with `redactSecrets` (code steps joined, so a
   multi-line key block is seen whole) before it is shown.
7. **Consent text did not fit the backend.** Kiro backends show "AI
   narration uses your Kiro credits once per story (at most twice with
   animated shorts)."; IDE models show the
   IDE model text. The animated toggle has a Kiro text and an IDE model
   text, both naming the possible second call.
8. **Run continuation had no time bound.** A delegating turn joins its open
   run only within `CONTINUE_GAP_MS` 30 min of the run's end.
9. **Stat labels were English in every language.** Units are localized
   (finding 6).

## Known limits

- A user who is already in Zen mode before pressing Fullscreen is toggled
  out of it, because `toggleZenMode` is the only enter command.
- With several editor groups the maximize toggle is blind: if the user
  changes the group layout during fullscreen, exit may maximize instead of
  restore.
- The repair round can double the cost of an animated short (two calls).
- Undo is offered only for the last delete: a second delete replaces the
  notice, so the first short cannot be brought back from the UI although
  the host keeps its file text for 60 s.
- A deleted v0.2 board (no card snapshot) comes back only as a template
  short, and only after its story is unhidden.
- Pending "Narrate in Kiro chat" requests still live in memory and are lost
  on reload.
- Real voice quality, the view badge and Zen fullscreen were tested only
  through code paths; they need the manual check below.

## Manual Kiro IDE checklist

Run these in Kiro IDE with the packaged
`dist/ide-extension/kiro-shorts-0.4.0.vsix`. Record each result here.

1. **Wheel in Play all.** Open the channel, press Play all, scroll down
   once, then up once. Expected: the next short plays, then the previous
   one; one notch moves one short.
   Result:
2. **Fullscreen.** Press Fullscreen in the channel player, with one and
   then two editor groups. Expected: the window goes fullscreen in Zen mode
   (with two groups the channel group is maximized); Exit fullscreen
   restores the side bar, panel, status bar and groups. Also leave with
   Escape Escape and press Exit: nothing breaks. Copy the result to the
   fullscreen section.
   Result:
3. **New short sign.** With the Reels view hidden, finish a story. Expected:
   the view badge and `Shorts +1` appear; opening the view clears both. With
   the view open, finish another: the "New short" cue appears at the top and
   opens the short on click.
   Result:
4. **One player at a time.** Play a short in the side view, then start one
   in the channel. Expected: the side view pauses; starting the side view
   again pauses the channel. Then hide the side bar, press Play all in the
   channel and finish a story: the channel keeps playing.
   Also make the side bar narrow (about 300 px) and tall: the rail buttons
   are compact and do not cover the captions.
   Result:
5. **AI titles.** For a story with an AI short, compare the card title in
   the feed's top bar, the channel card and the poster. Expected: all show
   the storyboard title, not the prompt.
   Result:
6. **Readable numbers.** Play an animated short with a stat prop, in English
   and in Turkish. Expected: a grouped number with its unit under it
   ("8,677 lines added", "8.677 satır eklendi") and the label in the pill.
   Result:
7. **Turkish voice.** Play a Turkish short with each persona on a machine
   with Microsoft Tolga. Expected: natural pitch; personas differ by speed
   and pauses.
   Result:
8. **Star.** Star a short in the side feed, one on a channel card and one in
   the channel player. Expected: the stars agree on both surfaces and after
   a reload; Starred lists them, with their folder.
   Result:
9. **Delete and Undo.** Delete a short on a card, press Undo within 6 s;
   delete another and wait. Expected: the first comes back; the second stays
   gone from the feed and the channel after a reload, is not narrated again,
   and `git status` of the workspace is unchanged.
   Result:
10. **Channel location.** Set "Channel page opens" to "Beside the active
    editor", close the channel and open it again. Expected: it opens beside
    the editor; with it open, Open Channel reveals it where it is.
    Result:
11. **Varied animated shorts.** With Animated shorts on, make AI shorts for
    two stories, and look at two template shorts. Expected: different sets,
    camera moves and endings between stories, no set twice in a row, and
    the same story shows the same scenes when opened again. Note whether a
    repair round happened (two narrator runs for one story).
    Result:

## Follow-ups

- Fill in the Result lines and the fullscreen result.
- Add the v0.4 lessons to `.kiro/steering/lessons-learned.md` in the user's
  checkout (this branch must not touch it).
- Demo mode for the screen recording, scheduled separately.
