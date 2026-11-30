---
inclusion: fileMatch
fileMatchPattern: "apps/ide-extension/**"
---

# IDE extension rules

These rules apply to `apps/ide-extension` (`@kiro-shorts/ide-extension`), the extension for Kiro IDE and for VS Code with the Kiro extension. The extension installs Kiro hooks that record each prompt as a local episode, watches the episodes, and plays them in a webview panel beside the editor.

## Hook contract

The recorder (`src/recorder/`, bundled to `dist/recorder/recorder.mjs`) runs inside the user's Kiro session on every hook event, so it must never get in the way.

- It prints nothing to stdout or stderr. With exit code 0, Kiro adds stdout to the agent's context; with a non-zero exit, Kiro sends stderr to the agent as an error and can block the prompt or the tool call.
- It always exits 0. `main()` is wrapped in `.catch(() => {})` and `.finally(() => process.exit(0))`, and every helper returns null or an empty value instead of throwing.
- It reads the hook payload as JSON from STDIN with a 3 s timeout and runs git with a 10 s timeout. Each hook entry has `timeout: 15` seconds.
- Hook commands: workspace scope runs `node .kiro/scripts/kiro-shorts-recorder.mjs <Trigger>`; global scope runs `node "<home>/.kiro/kiro-shorts/recorder.mjs" <Trigger> --scope global`.
- The exit-0 promise holds only once Node runs the script. A missing or pre-20 `node` makes every hook exit non-zero, so the setup command runs `node --version` (`src/host/node-check.ts`) and installs nothing when it fails or reports a major version below 20.
- Triggers: `UserPromptSubmit`, `PostToolUse`, `PostFileCreate`, `PostFileSave`, `PostFileDelete`, `PostTaskExec`, `Stop`. The IDE has no `SubagentStop`.
- `stoppedAt` is `Date.now()` at the Stop recorder's module load: the closest point to "the Stop hook fired". Latency is measured from it.
- Working-tree snapshots use a temporary `GIT_INDEX_FILE` in the OS temp directory (`git add -A .` then `git write-tree`). The temporary index starts as a copy of the repository's index (`git rev-parse --git-path index`), so git reuses its stat data instead of rehashing every file. The user's index and HEAD are never touched.

## Storage layout

All recorded data stays in the workspace, under `.kiro/episodes/`:

```text
.kiro/episodes/
├── .gitignore                          # "*", created when missing, so episodes stay out of git
├── open/<scope>-<sessionId>.jsonl      # events of a running episode, one JSON line each
├── <stoppedAt>-<sessionId>.episode.json # finished episodes, written as .tmp then renamed
├── spike-results.json                  # written by "Run Spike Checks"
└── spike-results.md
```

- Session ids pass `safeSessionId` before they become file names.
- The shapes live in `src/shared/episode.ts` (`EpisodeEvent`, `Episode`). Parsers validate shapes and never throw.
- The extension never edits the user's root `.gitignore`.

## Redaction

- The recorder runs the prompt through core-parser `redactPrompt` before writing it. If redaction fails, it stores `prompt: null` and `promptRedactionFailed: true`.
- The host runs `redactEpisodeForUi` on every episode before any `postMessage`: the prompt again, every `files[]` entry and every `changes[].path`. Entries that fail redaction are dropped.
- Tool payloads are never stored. Only `tool_name` is kept from `PostToolUse`; `tool_input` and `tool_response` can hold anything the agent saw or wrote.
- Import redaction only from `@kiro-shorts/core-parser`, never from deep paths.

## Webview CSP

The panel HTML comes from `src/host/webview-html.ts`:

```text
default-src 'none'; img-src <cspSource> data: blob:; media-src <cspSource> data: blob:; font-src <cspSource>; style-src <cspSource> 'unsafe-inline'; script-src 'nonce-<nonce>' <cspSource>; connect-src <cspSource>
```

- One module script with a fresh random nonce per document. No `unsafe-eval`, no `wasm-unsafe-eval`, no remote origins.
- Shiki uses the JavaScript regex engine (`shiki/engine/javascript`), never the WASM engine. Themes and grammars load as lazy chunks from the extension's own files.
- Inline styles only, no CSS files. `'unsafe-inline'` is allowed for styles alone, because Remotion and the panel set `style` attributes.
- `localResourceRoots` is limited to `dist/webview`.

## Import rules

- `src/shared/` has no Node and no DOM imports. Host, recorder and webview all import it.
- `src/recorder/` uses Node built-ins and core-parser only, never `vscode`. It must bundle into one self-contained file.
- `src/hooks/` and `src/host/spike-evidence.ts` use Node fs only, so tests run against temp directories without `vscode`.
- `src/webview/` is DOM only: no Node built-ins, no `vscode`. It talks to the host only through `vscode-api.ts`.
- Every message crossing the host/webview boundary passes `isWebviewMessage` or `isHostMessage`; anything else is dropped.
- No network APIs in `src/` (`fetch(`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`), no telemetry, analytics or LLM packages, and no import from `apps/web-studio`. `test/source-guard.test.ts` enforces this.

## Writes outside the workspace

- Episode recording needs a trusted workspace. In Restricted Mode, Kiro runs no hooks; the setup command says so and stops.
- Workspace scope writes only `.kiro/hooks/kiro-shorts-episodes.json`, `.kiro/scripts/kiro-shorts-recorder.mjs` and `.kiro/episodes/` in the open folder.
- Global scope writes `~/.kiro/hooks/kiro-shorts-episodes.json` and `~/.kiro/kiro-shorts/recorder.mjs` only after a modal confirmation that names both absolute paths. Remove deletes only those two files.
- Tests and agent sessions never write to the real `~/.kiro/`. Tests pass a temp home directory.

## Packaging

- `build/pack-vsix.ts` stages `dist/host`, `dist/recorder`, `dist/webview`, `README.md`, the root `LICENSE`, `THIRD_PARTY_NOTICES.md` and a shipping manifest in `dist/vsix-stage/`, then calls the `@vscode/vsce` `createVSIX` API.
- `THIRD_PARTY_NOTICES.md` lists every third-party package bundled into `dist/webview/` with its license text. When a bundled dependency is added or bumped, update it from the webview bundle's source map. Remotion keeps its own non-MIT license.
- `build/shipping-manifest.ts` renames the package to `kiro-shorts` and drops `private`, `type`, `scripts`, `dependencies` and `devDependencies`, so the `.vsix` carries no `workspace:*` specifier.
- The README has no relative links and no images, because vsce rejects relative links without a `repository` field.
- The `.vsix` goes to `dist/ide-extension/` at the repository root. Never commit it, never publish it, and never install it into the user's IDE from an agent session.
