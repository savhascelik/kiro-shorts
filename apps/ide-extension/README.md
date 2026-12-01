# Kiro Shorts

Kiro Shorts is a Kiro IDE (and VS Code) extension that records each Kiro prompt as a local episode and plays it as a vertical code reel in a Reels view beside your code.

## Getting started

1. Click the Kiro Shorts icon in the Activity Bar. On the first start in a trusted window the Reels view opens by itself.
2. Pick **Record All Kiro Windows** (recommended) or **This Workspace Only**. The card lists every file and folder each choice writes before you pick. Nothing is written until you press one of the buttons.
3. Send Kiro a prompt. When Kiro finishes, the episode appears in the Reels view.

You can drag the Reels view into the secondary side bar to keep it open next to the editor.

## Reels

Click an episode to play it as a 9:16 reel:

- **Prompt**: what you asked Kiro, as recorded after secret redaction.
- **Changes**: the tools Kiro used and the files it changed.
- **Code**: up to three code scenes from the episode's diff, with the changed lines animated from before to after.

Under the reel are play and pause, a scrubber, the time, and a narration button. The changed-file list below it shows each file's status, first changed line and line counts. Click a file, or a line number in a code scene, to open that file at that line in the editor.

Narration is off by default. When you turn it on, each scene is read aloud by a voice installed on this machine, chosen by language (English). If the machine has no local English voice, the button is disabled and the reel stays silent.

## All windows

The filter at the top switches between **This workspace** (the episodes of this window) and **All windows**. All windows lists the prompt runs of every Kiro window on this machine, as long as all Kiro windows are recorded. A run that is still working shows "running". Click a finished run to open its reel.

## Status bar

The status bar item on the right shows the recording state:

- `Shorts` with a record icon: recording is on. The tooltip says whether all Kiro windows or this workspace are recorded.
- `Shorts +N`: N new episodes arrived while the Reels view was hidden. Opening the view resets the count.
- `Shorts` with a slashed circle: recording is off.

Clicking the item opens the Reels view.

## Commands

- **Kiro Shorts: Open Reels** opens the Reels view.
- **Kiro Shorts: Set Up Episode Recording** asks once where to record (all Kiro windows or this workspace). Each choice lists the paths it writes, and picking it installs the hooks.
- **Kiro Shorts: Remove Episode Recording** removes the hook file and the recorder that Kiro Shorts installed, after a confirmation. Recorded episodes are kept.

The setup and remove commands are also in the Reels view's title menu.

## Requirements

- Node.js 20 or later on PATH. The Kiro hooks run the recorder with `node`. If `node` is missing or older, a hook fails and Kiro blocks the prompt, so setup checks `node --version` first and installs nothing when the check fails.
- A trusted workspace. Kiro runs no hooks in Restricted Mode.

## Privacy

- Everything stays on your machine. Episodes are written to `.kiro/episodes/` in your workspace, which is git-ignored.
- When all Kiro windows are recorded, the recorder in `~/.kiro/kiro-shorts/` also appends each redacted event to `~/.kiro/kiro-shorts/stream/` on this machine. Stream files older than 7 days are deleted, and at most 200 are kept.
- Prompt text and file paths pass secret redaction before they are stored or shown, and the code in a reel passes it before it reaches the view.
- Narration uses only voices that run on this machine.
- The extension makes no network requests and sends no telemetry.
- When the extension updates, a recorder copy in a workspace is refreshed automatically. A recorder copy in `~/.kiro/kiro-shorts/` is updated only after you choose **Update** in a notification.

## License

MIT. The extension bundles React, Shiki and the VS Code codicon font, which keep their own licenses (MIT for most, Apache-2.0 for diff-match-patch-es, CC-BY-4.0 for the codicons). THIRD_PARTY_NOTICES.md in the extension folder lists them with their license texts.
