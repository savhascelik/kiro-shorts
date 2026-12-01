# Kiro Shorts

Kiro Shorts is a Kiro IDE (and VS Code) extension that turns your Kiro work into narrated, animated vertical shorts beside your code. It records each Kiro prompt as a local episode, groups the episodes into stories (a whole workflow run, or a session of prompts), and a character narrator tells each story as a short: what was asked, what Kiro did, the key code moment and the result. A channel page lists every short so you can catch up on work you did not watch.

## Getting started

1. Click the Kiro Shorts icon in the Activity Bar. On the first start in a trusted window the Reels view opens by itself with a one-screen setup.
2. Choose where to record: **All Kiro windows** (recommended), **This workspace only** or **Not now**. The screen lists every file and folder that Save writes.
3. Choose when to make shorts (automatically when a story completes, only when you press **Make short**, or never), the narrator model, the language, where the channel page opens, animated shorts, and the voice, music and effects toggles.
4. Press **Save and start recording**. Nothing is written before you press Save.
5. Work with Kiro. When a story is complete and changed enough to be worth a short, it appears in the feed and on the channel page.

You can drag the Reels view into the secondary side bar to keep it open next to the editor. The gear in the view's title bar, and the Settings button in a short's top bar, reopen the same screen as settings.

## Stories

A story is one piece of work, not one prompt:

- A **workflow run** is the turn that launched the workflow, every step session of the run, step notifications and the final notification, grouped into one story. Its title comes from the prompt you typed, never from an internal workflow brief.
- A **session story** is a series of your prompts in one chat session. A pause of more than 30 minutes starts a new story.

Internal workflow briefs and notifications are never shown as your prompts. A story shows up only when it changed at least two files or eight lines, and only after it is complete (the workflow reported back, or Kiro has been idle for 10 minutes in a session or 30 minutes in a run).

## The narrator

Each short is written by one of three characters: The Crypt Keeper, The Mad Scientist or Ghost of Commits Past. The narrator receives only a small, secret-redacted digest of the story, never your files.

- **Kiro CLI**: when it is installed and signed in, the narrator runs `kiro-cli chat --no-interactive` in the background, once per story, with the model you picked (or **Auto**, which lets Kiro pick). This uses your Kiro credits once per story (at most twice with animated shorts, when the scenes need one repair call); a written short is cached and never paid for twice.
- **Narrate in Kiro chat**: without Kiro CLI, the rail button copies a narrator prompt to the clipboard. Paste it into Kiro chat; Kiro writes the reply to a git-ignored file in `.kiro/episodes/narrations/`, and the short updates when the file appears (within 30 minutes, in the same window). Kiro Shorts never types into your chat.
- **IDE models**: when the IDE offers language models, the setup screen lists them next to the Kiro CLI models. Picking one and pressing Save lets Kiro Shorts narrate with that model through the IDE. When none are found, the screen says so and the option is hidden.
- **No AI: template narration**: a built-in template narrator writes the short. It is also used when Kiro CLI is missing or not signed in, a run fails, or the IDE model is not available; a one-line notice tells you why, and **Make short** tries the AI again.
- In automatic mode only stories that end after you saved the setup are narrated by AI. Older stories get template shorts and a **Make short** button.

Kiro Shorts never signs you in. If Kiro CLI is not signed in, run `kiro-cli login` in a terminal yourself.

## Animated shorts

Every short plays as animated scenes drawn in code: a set, the narrator character, props such as a file stack, a code window or a test tube, effects and camera moves, with word-by-word captions. The numbers on screen come from the story itself, and code appears only as the real, redacted change.

With **Animated shorts** turned on in setup, the AI narrator also directs these scenes in the same call, following a short director's guide: which set suits which mood, the camera rhythm, how the characters share the stage, openings and endings, and variety rules such as never the same set twice in a row. The scenes are plain words from a fixed catalogue of 8 sets, 10 camera moves, 13 actions, 12 props and 9 effects, including flash and iris transitions; no code from the model is ever run. If the directed scenes are not valid, Kiro Shorts sends the problems back once and asks for corrected scenes, so a story can take two calls; whatever is still invalid uses a built-in scene. The reply gets longer, so a short uses more Kiro credits.

When it is off, and for template shorts, shorts use built-in scenes. They still vary from story to story: the same story always gets the same video, different stories get different sets, camera moves and endings.

Numbers on screen always carry their unit in the narration language, for example "8,677 lines added" or "8.677 satır eklendi".

## The feed

The view is a full-height feed with one short at a time:

- **Arrow Up / Arrow Down**, **Page Up / Page Down**, **Home**, **End** or the mouse wheel move between stories. **Space** plays and pauses.
- The top bar shows the title (the narrator's title once a short exists), the main changed file with its line counts, a chip while the narrator is writing, and small buttons that open the channel page and the settings.
- The round buttons on the right side play and pause, mute, switch the narrator character for this short, star it, open the key file at the changed line, make or rewrite the short and narrate in Kiro chat. In a short view they get smaller.
- When a new short is ready while the view is open, a **New short** notice at the top of the feed names it; click it to watch, or dismiss it.
- The history button opens a small list of all stories. Escape closes it.
- A short that plays to its end is marked as watched.
- Only one player plays at a time: starting a short here pauses the channel page, and the other way round.

## The channel page

**Kiro Shorts: Open Channel** (also the play icon in the view's title bar and the Open channel button in a short's top bar) opens the channel page as an editor tab, or beside the active editor if you choose that in the settings. There is only one channel page; when it is open, it is brought to the front where it is.

- A grid of thumbnails, each with the title, badges (**New** or **Watched**, **AI** or **Template**, the language and the length) and **Star** and **Delete** buttons.
- **This workspace** shows the shorts of the folders in this window. **All windows** shows every short Kiro Shorts made in any window, with the folder name. **Starred** shows the shorts you starred, from every window.
- Click a short to play it in a large player, or **Play all** to play the grid from the first. Each short starts the next when it ends. The mouse wheel and the left and right arrow keys move to the next or previous short; **Previous**, **Next**, **Delete** and **Back to grid** are in the bar above the player.
- **Delete** removes only the short Kiro Shorts saved, never your code, your episodes or any file in your workspace. The story is not narrated again, so it uses no more credits. A notice with **Undo** stays for a few seconds.
- **Fullscreen** uses the screen when the IDE allows it. Kiro IDE does not let a webview go fullscreen, so the player fills the page and Kiro Shorts turns on Zen mode, which makes the window fullscreen (with several editor groups it also maximizes the channel's group). Leaving fullscreen restores the layout.

## Sound

- **Voice**: the narration is spoken by a voice installed on this machine, chosen by the narration language and by character. The characters differ by speed and pauses, with the pitch kept near normal so that system voices, such as the Turkish one, stay natural. If the machine has no local voice of that language, the short plays without speech and the captions carry the story.
- **Music** and **effects**: a short music bed per mood and transition sounds, generated in code while the short plays. The music gets quieter while the narrator speaks.

Each part has its own setting, and the mute button silences all of them.

## Status bar

The status bar item on the right shows the recording state:

- `Shorts` with a record icon: recording is on. The tooltip says whether all Kiro windows or this workspace are recorded.
- `Shorts +N`: N new shorts became ready while the Reels view was hidden. The view's icon shows the same number as a badge. Opening the view resets both.
- `Shorts` with a slashed circle: recording is off.

Clicking the item opens the Reels view.

## Commands

- **Kiro Shorts: Open Reels** opens the Reels view.
- **Kiro Shorts: Open Channel** opens the channel page.
- **Kiro Shorts: Settings** opens the setup screen as settings (also the gear in the view's title bar).
- **Kiro Shorts: Set Up Episode Recording** asks once where to record (all Kiro windows or this workspace). Each choice lists the paths it writes, and picking it installs the hooks.
- **Kiro Shorts: Remove Episode Recording** removes the hook file and the recorder that Kiro Shorts installed, after a confirmation. Recorded episodes and shorts are kept.

## Settings

All settings apply to the whole application, not to a workspace, so a cloned repository cannot change the model or spend your credits.

- `kiroShorts.shorts.mode`: `auto`, `manual` or `off`.
- `kiroShorts.narrator.model`: `auto`, `template` (no AI), a model id from `kiro-cli chat --list-models`, or `lm:` followed by an IDE model id.
- `kiroShorts.narrator.language`: `en` (English), `tr` (Turkish) or `es` (Spanish).
- `kiroShorts.channel.location`: `editor` (an editor tab in the active group, the default) or `beside` (beside the active editor). A change applies the next time the channel page opens.
- `kiroShorts.shorts.animated`: let the AI narrator direct the animated scenes (off by default; one extra call per story only when the scenes need a fix).
- `kiroShorts.audio.voice`, `kiroShorts.audio.music`, `kiroShorts.audio.effects`: on or off.
- `kiroShorts.audio.neural`: the opt-in neural English voice, off by default. Turn it on in the setup screen ("Neural English voice (~90 MB)"); Save downloads the model once. English shorts are then voiced in the background and play with the neural voice and word-synced captions once the audio is ready; until then, and for Turkish and Spanish, the system voice plays. Turning it off deletes the model.
- **Demo mode** (command "Kiro Shorts: Demo Mode (Bundled Shorts)" or "Try demo mode" on the setup screen) plays bundled demo shorts with a pre-generated neural voice. It needs no Kiro CLI, no credits and no download, and leaves your own shorts untouched.

## Requirements

- Node.js 20 or later on PATH. The Kiro hooks run the recorder with `node`. If `node` is missing or older, a hook fails and Kiro blocks the prompt, so setup checks `node --version` first and installs nothing when the check fails.
- A trusted workspace. Kiro runs no hooks in Restricted Mode, and Kiro Shorts runs no git, no Kiro CLI and no IDE model there.
- Optional, for AI narration: Kiro CLI, signed in; or Kiro chat; or a language model offered by the IDE.

## Privacy

- Episodes are written to `.kiro/episodes/` in your workspace, which is git-ignored. Shorts and the watched, starred and deleted lists are kept in the extension's own storage folder. Deleting a short removes only its file there.
- When all Kiro windows are recorded, the recorder in `~/.kiro/kiro-shorts/` also appends each redacted event to `~/.kiro/kiro-shorts/stream/` on this machine. Stream files older than 7 days are deleted, and at most 200 are kept.
- Prompt text, file paths and code pass secret redaction before they are stored, shown, copied or given to the narrator.
- The only content that leaves your machine is the redacted story digest, sent by your own Kiro CLI to your Kiro account, pasted by you into Kiro chat, or sent by the IDE to the IDE model you picked. The extension sends no telemetry and makes no network request of its own, with one exception you control: if you turn on **Neural English voice** and press Save, it downloads the voice model (about 90 MB) once from huggingface.co. Nothing from your repository is part of that request, and turning the option off deletes the model.
- A narrator reply, from any path, is checked field by field before it is used. Directed scenes are plain data from a fixed vocabulary; no code from a reply is ever run. The one request for corrected scenes carries only the scene rules, the problems found and the previous scenes, not the story digest.
- Speech uses only voices that run on this machine.
- When the extension updates, a recorder copy in a workspace is refreshed automatically. A recorder copy in `~/.kiro/kiro-shorts/` is updated only after you choose **Update** in a notification.

## License

MIT. The extension bundles React, Shiki and the VS Code codicon font, which keep their own licenses (MIT for most, Apache-2.0 for diff-match-patch-es, CC-BY-4.0 for the codicons). THIRD_PARTY_NOTICES.md in the extension folder lists them with their license texts. Music, sound effects, characters and scenes are generated in code and ship no audio or image files.
