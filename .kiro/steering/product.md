---
inclusion: always
---

# Product: kiro-shorts

## Vision

kiro-shorts is a local-first web and CLI studio, licensed under MIT, that turns a repository's development history into interactive 9:16 vertical code stories. It shows how code and Kiro artifacts evolved, commit by commit, as short reels that developers can watch, scrub, and share. kiro-shorts also ships as an IDE extension for Kiro IDE and for VS Code with the Kiro extension, which records each Kiro prompt as a local episode and plays it in a panel beside the code.

## Target Users

- Developers who want to show what they built and how they built it.
- Kiro users who want to present their specs, steering, hooks, and workflows alongside the code those artifacts produced.
- Open-source maintainers who want short walkthroughs of changes for release notes and community updates.
- Hackathon teams, educators, and developer advocates who explain code changes in a short vertical format.

## Primary Use Cases

- Turn a range of git commits into a vertical code story that animates each change.
- Show a feature's path from a `.kiro/` spec to the code that implements it.
- Produce shareable reels for demos, social posts, release notes, and talks.
- Explore a public GitHub repository's recent history as a reel without cloning it by hand.
- Review your own work in a compact, replayable form.

## Input Sources

kiro-shorts reads exactly four kinds of input:

1. **Local repository git commit diffs**: the commit history and diffs of a repository on the user's machine.
2. **`.kiro/` artifacts**: the repository's specs, steering, hooks, and workflows.
3. **Public GitHub repository URL**: an HTTPS URL of a public GitHub repository that the user pastes into the web studio.
4. **Kiro hook episodes**: one episode per Kiro prompt (the redacted prompt, tool names, changed files, and a working-tree diff), recorded locally by the IDE extension's recorder hook into the git-ignored `.kiro/episodes/` folder of the workspace.

The web studio fetches a public GitHub repository only after the user explicitly pastes the URL and starts the fetch. kiro-shorts never fetches a repository automatically, in the background, or on page load.

## Output

The output is interactive 9:16 vertical code stories: reels that animate code changes with token-level transitions and that the user can play, pause, and scrub in the browser.

## Operating Modes

### Deterministic Mode (default)

Deterministic Mode is the default mode. It makes zero LLM calls. Identical inputs always produce identical reel output, so a reel can be regenerated and verified at any time.

### Narrator (optional, opt-in)

The Narrator is an optional, opt-in feature. It is off unless the user explicitly invokes it.

- The Narrator operates only on redacted content. Secrets are masked before any content reaches it.
- The Narrator is a native Kiro custom subagent defined by the agent file `.kiro/agents/reel-director.md`.
- The Narrator runs inside the user's Kiro session and requires zero external LLM API keys.
- The Narrator writes its output as a Storyboard JSON file on the local machine. The file describes reel scenes and narration text, and the studio reads it to render a narrated reel.

## Local-First Data Rule

- kiro-shorts keeps repository content, redacted content, and Storyboard JSON files on the local machine.
- kiro-shorts has no backend service, telemetry, or upload step.
- The IDE extension makes no network calls. Its hooks, recorder, episode files, and webview all stay on the local machine.
- When the user records all Kiro windows, the global recorder also appends redacted events to `~/.kiro/kiro-shorts/stream/` on the local machine.
- The only path by which repository content leaves the local machine is the user's own Kiro session, when the user explicitly invokes the Narrator on redacted content.
- Fetching a public GitHub repository is a download that the user starts. It never uploads local repository content.

## Licensing

kiro-shorts is open source under the MIT License. All workspace packages declare the `MIT` license identifier.
