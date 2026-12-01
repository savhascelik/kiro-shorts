# Kiro Shorts

What did Kiro do while you were away? Watch it in 30 seconds.

Kiro Shorts is an extension for Kiro IDE. It records each Kiro prompt on your machine, groups the prompts into stories (a whole workflow run, or a series of prompts in one session), and turns each story into a short animated 9:16 video that plays next to your code. A character narrator tells what was asked, what Kiro changed and why, and which file to look at first. A channel page keeps every short, so you can catch up on work you did not watch.

Install it from Open VSX: https://open-vsx.org/extension/savhascelik/kiro-shorts

Watch the demo in your browser: https://shorts.flownie.com

The project is open source under the MIT License.

## Try it

The quickest way is the web showcase. Pick one of six stories, press Run in Kiro, and the page replays what the extension records (the prompt hook, the tools, the git diff, the end of the turn) before the short plays in a side panel. It needs no Kiro, no account and no download.

The six demo shorts are curated. Their storyboards and scenes were written in English from real recorded stories of this repository, following the narrator prompt and checked by the same validators, because the AI shorts in the author's own cache were in Turkish. Each one is marked `curated: true` in `showcase/demo-pack/manifest.json`. Shorts you make with the extension are written by your own Kiro CLI session or by the built-in template narrator.

To try it inside Kiro IDE without any work of your own, install the extension and run **Kiro Shorts: Demo Mode (Bundled Shorts)** from the Command Palette. It plays the same six shorts with their voice and needs no Kiro CLI, no credits and no model download.

## Install

Install **Kiro Shorts** from Open VSX in Kiro IDE (Extensions view, search "Kiro Shorts"), or install a `.vsix` with Extensions: Install from VSIX. Then open the Kiro Shorts icon in the Activity Bar. A single setup screen asks where to record (all Kiro windows or this workspace), when to make shorts, which narrator to use and which sounds to play. Nothing is written to disk before you press Save.

You need Node.js 20.19 or later on your PATH, because the hooks run a small Node script, and a trusted workspace. Kiro CLI is optional. With it signed in, an AI model writes the narration once per story with your own Kiro credits. Without it, a template narrator writes the shorts.

## How it works

Kiro hooks run a small recorder on `UserPromptSubmit`, `PostToolUse` and `Stop`. For each prompt it stores the redacted prompt, the tool names, the changed files and a snapshot of the working tree, in a git-ignored `.kiro/episodes/` folder. The snapshot uses a temporary git index, so your own index and history are never touched.

The extension groups these episodes into stories. A workflow run with many steps becomes one story, and internal step briefs and notifications never appear as your prompts. When a story is complete, the narrator receives a small redacted digest of it and returns a storyboard and a scene script as JSON. The scene script uses a fixed vocabulary of sets, characters, props and camera moves, and every reply is validated. The model never writes code that runs. If the reply is not valid, the extension asks for one correction and then falls back to a scene script of its own.

The player draws everything in code as SVG and animates the real code change with Shiki Magic Move. Sound is the system voice by default. English can use an optional neural voice (Kokoro through HeadTTS), which downloads an 88 MB model once after you agree to it on the setup screen.

## Privacy

There is no backend, no telemetry and no upload. Prompts, paths and code are redacted when they are recorded and again before they are shown or narrated. The only content that leaves your machine is the redacted story digest, and only when you use AI narration: it goes through your own Kiro CLI to your Kiro account, into Kiro chat when you paste it there yourself, or to a language model the IDE offers if you pick one. The neural voice model is the one download the extension makes, and only after you choose it. Deleting a short removes only that short; the extension never changes your code.

## How we used Kiro

The extension is built on Kiro's own features, and the repository was built with Kiro.

Hooks are the product's input. Kiro's v1 hook format is shared by the IDE and the CLI, and both load global hooks from `~/.kiro/hooks/` ([Kiro docs](https://kiro.dev/docs/ide/whats-new-v1/hooks/)). Kiro Shorts installs its hooks there once, so every Kiro window is recorded without adding files to your repositories. Before relying on any field we recorded real payloads with a temporary probe hook (`.kiro/hooks/episode-probe.json`, now disabled). That is how we learned that in Kiro IDE the prompt arrives in the STDIN field `prompt` and the `USER_PROMPT` variable is not set, and that `Stop` carries no final message.

Narration runs Kiro CLI in headless mode (`kiro-cli chat --no-interactive`) as a background process, one call per story, with tools turned off. We checked the CLI's real output before trusting it: in version 2.27, `whoami` prints `accountType`, `provider` and `email` at the top level, and our first version, which expected an `account` field, took every signed-in user for signed out. One of the demo shorts tells that story. Users without Kiro CLI can paste the same narrator prompt into Kiro chat, and the extension picks up the reply file.

Specs in `.kiro/specs/` cover the monorepo foundation, the core parser, the web studio feed and the narrator voice, and `.kiro/hooks/test-after-task.json` runs the test suite after every finished spec task. Steering in `.kiro/steering/` holds the product, tech and structure rules, plus files that load only for matching paths (the extension, reel rendering, the scene language). A custom agent, `.kiro/agents/reel-director.md`, wrote the first narrated showcase, and its rules became the narrator prompt the extension sends. The larger releases were built as multi-step Kiro workflows in separate git worktrees with review steps. `.kiro/steering/lessons-learned.md` records the mistakes and surprises we hit along the way, so later sessions did not repeat them.

## Repository layout

`apps/ide-extension` is the extension. `apps/web-studio` is the browser studio and the static showcase. `packages/core-parser` parses git diffs and `.kiro/` files and redacts secrets. `packages/scene-script` defines the scene language and its validator. `packages/reel-player` is the frame clock, the player and the animated character and set library. `showcase/demo-pack/` holds the six demo shorts with their audio, and `spikes/headtts/` the tooling that generated that audio.

## Build from source

```text
pnpm install
pnpm build
pnpm test
pnpm --filter @kiro-shorts/ide-extension package:vsix
pnpm --filter @kiro-shorts/web-studio build:showcase
```

The `.vsix` is written to `dist/ide-extension/`. The showcase is written to `apps/web-studio/dist/showcase/` as static files; serve it over HTTP (it does not work from `file://`). In the showcase, `?record` shows only the short on black for screen recording.

## License

MIT, see `LICENSE`. Third-party notices are in `apps/ide-extension/THIRD_PARTY_NOTICES.md` and `packages/narrator-voice/THIRD_PARTY_NOTICES.md`. The neural voice is Kokoro-82M (Apache-2.0) run through HeadTTS (MIT); `docs/tts-spike-headtts.md` lists every licence in that chain and explains why eSpeak NG (GPL-3.0) is not used.
