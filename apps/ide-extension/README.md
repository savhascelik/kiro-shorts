# Kiro Shorts

Kiro Shorts is a Kiro IDE (and VS Code) extension that turns your Kiro work into narrated vertical shorts beside your code. It records each Kiro prompt as a local episode, groups the episodes into stories (a whole workflow run, or a session of prompts), and a character narrator tells each story as a short: what was asked, what Kiro did, the key code moment and the result.

## Getting started

1. Click the Kiro Shorts icon in the Activity Bar. On the first start in a trusted window the Reels view opens by itself with a one-screen setup.
2. Choose where to record: **All Kiro windows** (recommended), **This workspace only** or **Not now**. The screen lists every file and folder that Save writes.
3. Choose when to make shorts (automatically when a story completes, only when you press **Make short**, or never), the narrator model, the language and the voice, music and effects toggles.
4. Press **Save and start recording**. Nothing is written before you press Save.
5. Work with Kiro. When a story is complete and changed enough to be worth a short, it appears in the feed.

You can drag the Reels view into the secondary side bar to keep it open next to the editor. The gear in the view's title bar reopens the same screen as settings.

## Stories

A story is one piece of work, not one prompt:

- A **workflow run** is the turn that launched the workflow, every step session of the run and the final notification, grouped into one story.
- A **session story** is a series of your prompts in one chat session. A pause of more than 30 minutes starts a new story.

Internal workflow briefs and notifications are never shown as your prompts. A story shows up only when it changed at least two files or eight lines, and only after it is complete (the workflow reported back, or Kiro has been idle for 10 minutes in a session or 30 minutes in a run).

## The narrator

Each short is written by one of three characters: The Crypt Keeper, The Mad Scientist or Ghost of Commits Past.

- With **Kiro CLI** installed and signed in, the narrator runs `kiro-cli chat --no-interactive` in the background, once per story, with the model you picked (or **Auto**, which lets Kiro pick). It receives only a small, secret-redacted digest of the story, never your files. This uses your Kiro credits once per story; a written short is cached and never paid for twice.
- Without Kiro CLI, when it is not signed in, when a run fails, or when you pick **No AI: template narration**, a built-in template narrator writes the short. A one-line notice tells you why, and **Make short** tries the AI again.
- In automatic mode only stories that end after you saved the setup are narrated by AI. Older stories get template shorts and a **Make short** button.

Kiro Shorts never signs you in. If Kiro CLI is not signed in, run `kiro-cli login` in a terminal yourself.

## The feed

The view is a full-height feed with one short at a time:

- **Arrow Up / Arrow Down**, **Page Up / Page Down**, **Home**, **End** or the mouse wheel move between stories. **Space** plays and pauses.
- The top bar shows the title, the main changed file with its line counts, and a chip while the narrator is writing.
- The buttons on the right side play and pause, mute, switch the narrator character for this short, open the key file at the changed line, and make or rewrite the short.
- The history button opens a small list of all stories. Escape closes it.
- Captions highlight the narration word by word.

## Sound

- **Voice**: the narration is spoken by a voice installed on this machine, chosen by language (English) and by character. If the machine has no local English voice, the short plays without speech and the captions carry the story.
- **Music** and **effects**: a short music bed per mood and transition sounds, generated in code while the short plays. The music gets quieter while the narrator speaks.

Each part has its own setting, and the mute button silences all of them.

## Status bar

The status bar item on the right shows the recording state:

- `Shorts` with a record icon: recording is on. The tooltip says whether all Kiro windows or this workspace are recorded.
- `Shorts +N`: N new shorts became ready while the Reels view was hidden. Opening the view resets the count.
- `Shorts` with a slashed circle: recording is off.

Clicking the item opens the Reels view.

## Commands

- **Kiro Shorts: Open Reels** opens the Reels view.
- **Kiro Shorts: Settings** opens the setup screen as settings (also the gear in the view's title bar).
- **Kiro Shorts: Set Up Episode Recording** asks once where to record (all Kiro windows or this workspace). Each choice lists the paths it writes, and picking it installs the hooks.
- **Kiro Shorts: Remove Episode Recording** removes the hook file and the recorder that Kiro Shorts installed, after a confirmation. Recorded episodes and shorts are kept.

## Settings

All settings apply to the whole application, not to a workspace, so a cloned repository cannot change the model or spend your credits.

- `kiroShorts.shorts.mode`: `auto`, `manual` or `off`.
- `kiroShorts.narrator.model`: `auto`, `template` (no AI) or a model id from `kiro-cli chat --list-models`.
- `kiroShorts.narrator.language`: `en` (the only language in this release).
- `kiroShorts.audio.voice`, `kiroShorts.audio.music`, `kiroShorts.audio.effects`: on or off.

## Requirements

- Node.js 20 or later on PATH. The Kiro hooks run the recorder with `node`. If `node` is missing or older, a hook fails and Kiro blocks the prompt, so setup checks `node --version` first and installs nothing when the check fails.
- A trusted workspace. Kiro runs no hooks in Restricted Mode, and Kiro Shorts runs no git and no Kiro CLI there.
- Optional: Kiro CLI, signed in, for AI narration.

## Privacy

- Episodes are written to `.kiro/episodes/` in your workspace, which is git-ignored. Shorts are cached in the extension's own storage folder.
- When all Kiro windows are recorded, the recorder in `~/.kiro/kiro-shorts/` also appends each redacted event to `~/.kiro/kiro-shorts/stream/` on this machine. Stream files older than 7 days are deleted, and at most 200 are kept.
- Prompt text, file paths and code pass secret redaction before they are stored, shown or given to the narrator.
- The only content that leaves your machine is the redacted story digest, sent by your own Kiro CLI to your Kiro account when AI narration is on. The extension itself makes no network requests and sends no telemetry.
- Speech uses only voices that run on this machine.
- When the extension updates, a recorder copy in a workspace is refreshed automatically. A recorder copy in `~/.kiro/kiro-shorts/` is updated only after you choose **Update** in a notification.

## License

MIT. The extension bundles React, Shiki and the VS Code codicon font, which keep their own licenses (MIT for most, Apache-2.0 for diff-match-patch-es, CC-BY-4.0 for the codicons). THIRD_PARTY_NOTICES.md in the extension folder lists them with their license texts. Music and sound effects are generated in code and ship no audio files.
