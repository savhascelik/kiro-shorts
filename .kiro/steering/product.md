---
inclusion: always
---

# Product: kiro-shorts

## Vision

kiro-shorts is a local-first web and CLI studio, licensed under MIT, that turns a repository's development history into interactive 9:16 vertical code stories. It shows how code and Kiro artifacts evolved, commit by commit, as short reels that developers can watch, scrub, and share. kiro-shorts also ships as an IDE extension for Kiro IDE and for VS Code with the Kiro extension, which records your Kiro work as local episodes, groups it into stories, and plays each story as a narrated, animated vertical short in a panel beside the code and on a channel page that lists every short.

## Target Users

- Developers who want to show what they built and how they built it.
- Kiro users who want to present their specs, steering, hooks, and workflows alongside the code those artifacts produced.
- Open-source maintainers who want short walkthroughs of changes for release notes and community updates.
- Hackathon teams, educators, and developer advocates who explain code changes in a short vertical format.

## Primary Use Cases

- Turn a range of git commits into a vertical code story that animates each change.
- Show a feature's path from a `.kiro/` spec to the code that implements it.
- Produce shareable reels for demos, social posts, release notes, and talks.
- Watch a narrated recap of a Kiro workflow run or session that you did not watch, or want to share.
- Browse every short of this workspace or of all Kiro windows on the channel page, see which ones are new, and play them back to back in a large player.
- Review your own work in a compact, replayable form.

## Input Sources

kiro-shorts reads exactly three kinds of input:

1. **Local repository git commit diffs**: the commit history and diffs of a repository on the user's machine.
2. **`.kiro/` artifacts**: the repository's specs, steering, hooks, and workflows.
3. **Kiro hook episodes**: one episode per Kiro prompt (the redacted prompt, tool names, changed files, and a working-tree diff), recorded locally by the IDE extension's recorder hook into the git-ignored `.kiro/episodes/` folder of the workspace.

## Output

The output is interactive 9:16 vertical code stories: reels that animate code changes with token-level transitions and that the user can play, pause, and scrub in the browser.

## Operating Modes

### Deterministic Mode (default)

Deterministic Mode is the default mode of the web studio and CLI. It makes zero LLM calls. Identical inputs always produce identical reel output, so a reel can be regenerated and verified at any time. In the IDE extension, the template narrator is the deterministic path: it also makes zero LLM calls.

### Narrator (optional, opt-in)

The Narrator is an optional, opt-in feature. In the web studio it is off unless the user explicitly invokes it. In the IDE extension the user opts in on the one-screen setup: the screen preselects automatic AI narration with the `auto` model, states that AI narration uses the user's Kiro credits once per story (at most twice with animated shorts), and nothing runs before the user presses Save. Choosing "No AI: template narration" keeps the extension on the template narrator.

- The Narrator operates only on redacted content. Secrets are masked before any content reaches it.
- The Narrator is the `reel-director` character. In the IDE extension it runs in the background through Kiro CLI headless mode (`kiro-cli chat --no-interactive`), one call per story, plus at most one scene repair call when animated scenes fail validation, and never per prompt, with the model the user picked in setup, on a small redacted digest of the story. The narrated web studio showcase uses the native Kiro custom subagent defined by `.kiro/agents/reel-director.md`.
- Without Kiro CLI, the extension offers two more paths. "Narrate in Kiro chat" copies the same narrator prompt to the clipboard; the user pastes it into Kiro chat, the agent writes the reply to a git-ignored file in the workspace, and the extension validates and adopts it. Nothing is sent to the chat by the extension. An IDE language model (`vscode.lm`) the user picked in setup narrates inside the user's IDE session, after the user pressed Save.
- All of them run inside the user's Kiro session and account (or the user's IDE session for an IDE model), and require zero external LLM API keys.
- When Kiro CLI is missing, not signed in or fails, when the IDE model is unavailable, or the user chose no AI, a deterministic template narrator writes the short.
- With the opt-in animated shorts setting, the narrator call also directs the scenes as plain data in a fixed scene language; scenes that fail validation get one repair call with the validation errors, and without the setting, or when a scene is still invalid, a deterministic scene script is used. Model-written code is never executed.
- The Narrator writes its output as a Storyboard JSON file on the local machine. The file describes reel scenes and narration text, and the studio reads it to render a narrated reel.

## Voice and Demo mode (IDE extension)

- Default narration voice is the browser `speechSynthesis` with the system's local voices. The opt-in neural English voice (HeadTTS English G2P and Kokoro-82M q8 on onnxruntime-web WebAssembly, in a Node child process of the extension host) voices English shorts only, in the background, after a short is written. Other languages and shorts whose audio is not ready yet keep the system voice. Hooks never run synthesis.
- Demo mode plays a bundled demo pack (`showcase/demo-pack/`, shipped as `demo-pack/` in the .vsix) with pre-generated neural audio. It needs no Kiro CLI, no credits and no model download, never mixes demo shorts into the user's short cache, and says so when the pack is missing.

## Local-First Data Rule

- kiro-shorts keeps repository content, redacted content, and Storyboard JSON files on the local machine.
- kiro-shorts has no backend service, telemetry, or upload step.
- The IDE extension makes no network calls of its own, with one explicit exception: the opt-in neural English voice. Only after the user turns "Neural English voice (~90 MB)" on and presses Save, the extension downloads the voice model once from `huggingface.co` (one pinned revision, SHA-256 checked, with progress); afterwards it runs offline, and turning the option off deletes the model. No repository content, prompt or story text is ever sent in that download. Its hooks, recorder, episode files, and webview all stay on the local machine.
- When the user records all Kiro windows, the global recorder also appends redacted events to `~/.kiro/kiro-shorts/stream/` on the local machine.
- The only path by which repository content leaves the local machine is the user's own Kiro session, when the user explicitly invokes the Narrator on redacted content or turns on AI narration in the extension's setup. An IDE model the user picked in setup receives the same redacted digest through the IDE's own language model API.

## Licensing

kiro-shorts is open source under the MIT License. All workspace packages declare the `MIT` license identifier.
