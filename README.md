# Kiro Shorts

What did Kiro do while you were away? Watch it in 30 seconds.

Kiro Shorts is an extension for Kiro IDE (and VS Code with the Kiro extension). It records each Kiro prompt as a local episode, groups the episodes into stories (a whole workflow run, or a series of prompts), and plays each story as a narrated, animated 9:16 short beside your code. A character narrator tells it: what you asked, what Kiro did, the one code moment that matters, and how it ended. A channel page lists every short so you can catch up on work you did not watch.

<!-- SCREENSHOT (add by hand): the Reels feed next to the editor, one short playing -->
<!-- SCREENSHOT (add by hand): the channel page grid with New and Watched badges -->

Everything runs on your machine. MIT licensed.

## Try it without installing anything

The static showcase plays six real shorts about this repository's own Kiro history, with a neural English voice and captions lit word by word. It needs no Kiro, no Kiro CLI, no credits and no model download: the voice is pre-generated audio that ships in `showcase/demo-pack/`.

The six demo shorts are curated: their storyboards and scene scripts were written in English from real recorded stories of this repository, following the narrator prompt and checked by the same validators, because the AI shorts in the author's own cache were in Turkish. Each one is marked `curated: true` in `showcase/demo-pack/manifest.json`. Shorts you make with the extension are written by your own Kiro CLI session or the template narrator.

```text
pnpm install
pnpm --filter @kiro-shorts/web-studio build:showcase     # writes apps/web-studio/dist/showcase/
pnpm --filter @kiro-shorts/web-studio preview:showcase   # serves it, open the printed URL
```

`apps/web-studio/dist/showcase/` is a folder of static files (`index.html`, `assets/`, `demo-pack/`) with relative URLs. Copy it to any static host, or serve it with any file server (`file://` does not work, the page fetches its own files). The page makes no request except for its own files.

Keys: `Space` or `K` play/pause, `N` / `P` or the arrows next/previous, `1` to `9` jump, `M` mute, `F` fullscreen, `R` recording mode.

Recording mode (`R`, or open the page with `?record`) shows only the short on black, with no controls and no cursor, and plays through the whole pack. Add `?loop` to start over after the last short. The first key press or click starts playback; browsers need it before they play sound.

## Install the extension

1. `pnpm install && pnpm build`
2. `pnpm --filter @kiro-shorts/ide-extension package:vsix` writes `dist/ide-extension/kiro-shorts-<version>.vsix`.
3. In Kiro: Extensions, `...`, Install from VSIX.
4. Open the Kiro Shorts icon in the Activity Bar and follow the one-screen setup. Nothing is written before you press **Save**.

Requirements: Node.js 20.19 or later on PATH (the hooks run the recorder with `node`) and a trusted workspace. Kiro CLI is optional and only needed for AI narration. The extension's own README is `apps/ide-extension/README.md`.

### Demo mode

The extension can play the same demo pack inside the IDE, so a new user (or a judge) sees finished shorts before any of their own work exists. The pack is `showcase/demo-pack/`; the extension reads it from the .vsix. To start it, open the Command Palette and run **Kiro Shorts: Demo Mode (Bundled Shorts)**. A banner above the feed marks the demo and has a button to leave it. Demo mode needs no Kiro CLI, no credits and no model download, and it never touches your own shorts.

## How it works

1. **Hooks record.** Kiro hooks (`UserPromptSubmit`, `PostToolUse`, `Stop`) run a small Node recorder that writes one episode per prompt to a git-ignored `.kiro/episodes/` folder: redacted prompt, tool names, changed files, a working-tree diff.
2. **Stories group.** Episodes become stories. Workflow step briefs and notifications are folded into one story; they never show up as your prompts.
3. **A narrator writes.** The `reel-director` writes the story: a title, a persona, one line per beat, and a scene script. In the extension this is `kiro-cli chat --no-interactive`, one call per story, on a small redacted digest.
4. **A validator checks.** The reply is plain JSON checked against a fixed vocabulary (`packages/scene-script`). Code from a model is never run. If the scenes are invalid they go back once with the list of problems, then a deterministic script takes over.
5. **The player draws.** Sets, characters, props and effects are procedural SVG (`packages/reel-player`). Numbers on screen come from the story card. Code appears as the real, redacted change, animated with Shiki Magic Move.
6. **The voice speaks.** Local system voices by default. English can use a neural voice (Kokoro through HeadTTS, MIT, no eSpeak) that you opt into.

Repository layout:

| Path | What it holds |
| --- | --- |
| `apps/ide-extension` | The extension: recorder, story engine, narrator paths, feed, channel page |
| `apps/web-studio` | Browser studio, and the static showcase (`src/pack-showcase/`) |
| `packages/core-parser` | Git diff and `.kiro/` parsing, secret redaction |
| `packages/scene-script` | The scene language: schema, validator, fallback, director's guide |
| `packages/reel-player` | Frame clock, player, reel compositions, animated shot library |
| `showcase/demo-pack/` | The demo pack: shorts, neural audio, word times |
| `spikes/headtts/` | HeadTTS tooling and `make-demo-pack.mjs`, which generated the audio |

## Privacy

- Local first. There is no backend, no telemetry and no upload step. The extension makes no network calls of its own.
- Prompt text, file paths and code pass secret redaction when they are recorded, and again before they are shown, copied or narrated.
- The only content that leaves your machine is the redacted story digest, sent by your own Kiro CLI to your own Kiro account, pasted by you into Kiro chat, or sent by the IDE to a language model you picked. AI narration is opt-in on the setup screen and uses your Kiro credits once per story.
- The neural voice is opt-in too. It needs an 88 MB model download that happens only after you choose it and press Save. Without it, the extension speaks with voices already installed on your computer. The demo pack's audio is pre-generated and needs no download.
- Deleting a short removes only its cached file. Your code and episodes are not touched.

## Licences

MIT (see `LICENSE`). Third-party notices: `apps/ide-extension/THIRD_PARTY_NOTICES.md` (React, Shiki, codicons) and `packages/narrator-voice/THIRD_PARTY_NOTICES.md`. The neural voice is Kokoro-82M (Apache-2.0) run through HeadTTS (MIT, CMUdict-based G2P); the spike report `docs/tts-spike-headtts.md` lists every licence in the chain and why eSpeak NG (GPL-3.0) is left out. The Remotion player was replaced by our own MIT `@kiro-shorts/reel-player` for licence reasons.

## How we used Kiro

Kiro Shorts was built with Kiro and is built from Kiro's own traces. The evidence is in the repository.

- **Specs.** `.kiro/specs/` holds requirements, design and tasks for the monorepo foundation, the core parser, the web studio feed and the narrator voice. A hook, `.kiro/hooks/test-after-task.json`, runs the whole test suite after every completed spec task.
- **Steering.** `.kiro/steering/` has seven files (`product`, `tech`, `structure`, `reel-rendering`, `scene-language`, `ide-extension`, `narrator-personas`). Three of them (`reel-rendering`, `scene-language`, `ide-extension`) load only for matching paths, so the agent gets scene rules when it edits the scene language and extension rules when it edits the extension. The tech file pins versions and records excluded upgrades.
- **Hooks as the product's input.** The extension's recorder is a set of Kiro hooks. We probed the real payloads in Kiro IDE and found that the docs and the IDE differ: `UserPromptSubmit` carries the prompt in the STDIN field `prompt` and does not set `USER_PROMPT`; `Stop` has no final message; `SubagentStop` does not exist in the IDE. We also observed that Kiro IDE loads hooks from the global `~/.kiro/hooks/`, although the docs state this only for the CLI. That is why one install can record every Kiro window without adding files to repositories. The contract is written down in `.kiro/steering/ide-extension.md`.
- **A custom agent.** `.kiro/agents/reel-director.md` is a Kiro custom subagent with read and write tools and the persona steering as a resource. It wrote the narrated showcase storyboard; a check then confirms it changed nothing but narration fields.
- **Workflows.** Large changes (v0.2, v0.3, v0.4, this submission) were built as multi-step Kiro workflows in separate git worktrees, with review steps. Those runs are also the material for the demo shorts: "Four features and a new channel" is a 240-file workflow run.
- **Headless Kiro CLI.** The extension narrates by running `kiro-cli chat --no-interactive` as a background child process, one call per story. We checked its real output shape (`whoami` in CLI 2.27 prints `accountType`, `provider`, `email` at the top level) after the first version guessed wrong. One of the demo shorts tells that story.
- **Lessons learned as steering.** `.kiro/steering/lessons-learned.md` records mistakes and surprises (hook facts, licence traps such as phonemizer's GPL-3.0, Windows shell limits) so the next session does not repeat them. It is a local file in the author's checkout and is not part of this repository snapshot.

## Development

```text
pnpm install
pnpm build        # every package and the studio (the static showcase has its own build:showcase)
pnpm test         # vitest in single-run mode, every package
pnpm typecheck
```

Regenerating the demo audio (needs about 90 MB of model files, fetched once into `spikes/headtts/node_modules/`):

```text
cd spikes/headtts
pnpm install --ignore-workspace
node download.mjs --dtype q8 --voices bm_george,am_puck,af_nicole
node make-demo-pack.mjs
```
