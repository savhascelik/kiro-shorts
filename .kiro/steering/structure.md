---
inclusion: always
---

# Structure: kiro-shorts workspace layout and modularity rules

kiro-shorts is a pnpm workspace with two tiers: shared packages under `packages/` and runnable apps under `apps/`. This file records where code lives, which package owns what, and the rules that keep modules small and navigable.

## Directory layout

```text
kiro-shorts/
├── package.json              # Root manifest: private, scripts fan out with pnpm -r
├── pnpm-workspace.yaml       # Workspace globs: packages/*, apps/*
├── tsconfig.base.json        # Shared strict compiler options, extended by every package
├── LICENSE                   # MIT
├── .gitignore
├── .kiro/
│   ├── specs/                # Feature specs (requirements, design, tasks)
│   └── steering/             # Agent guidance: product.md, tech.md, structure.md, reel-rendering.md, ide-extension.md, scene-language.md
├── packages/
│   ├── core-parser/          # @kiro-shorts/core-parser
│   │   ├── package.json
│   │   ├── tsconfig.json     # extends ../../tsconfig.base.json
│   │   ├── src/
│   │   │   └── index.ts      # Public entry module (named, typed exports)
│   │   └── test/
│   │       ├── clamp-frame.test.ts
│   │       ├── clamp-frame.property.test.ts
│   │       └── workspace/    # Workspace invariant tests (manifests, tsconfig, steering)
│   ├── scene-script/         # @kiro-shorts/scene-script (source-only, zero dependencies)
│   │   ├── src/              # vocabulary, types, safe-text, validate, fallback, prompt-lines, index.ts
│   │   └── test/             # Vitest tests in the Node environment (fast-check properties included)
│   └── reel-player/          # @kiro-shorts/reel-player (source-only, React)
│       ├── package.json      # exports point at src/index.ts
│       ├── tsconfig.json     # extends ../../tsconfig.base.json, jsx: react-jsx
│       ├── vitest.config.ts  # jsdom test environment
│       ├── src/
│       │   ├── index.ts      # Public entry: player runtime and reel API
│       │   ├── player/       # Player runtime: frame clock, Player, Thumbnail, Sequence
│       │   └── reels/        # Reel compositions (reel-rendering.md applies here)
│       │       └── animated/ # Scene-script interpreter AnimatedShot: sets/, cast/, props/, effects/ (scene-language.md)
│       └── test/             # Vitest tests (player/, reels/, guards/)
└── apps/
    ├── web-studio/           # @kiro-shorts/web-studio (React 19 + Vite)
    │   ├── package.json
    │   ├── tsconfig.json     # extends ../../tsconfig.base.json, jsx: react-jsx
    │   ├── vite.config.ts    # Vite + Vitest config (jsdom test environment)
    │   ├── index.html        # Vite HTML entry with #root and module script
    │   └── src/
    │       ├── main.tsx      # Mounts <App /> with createRoot
    │       ├── App.tsx       # Root component
    │       └── App.test.tsx  # Co-located jsdom mount test
    └── ide-extension/        # @kiro-shorts/ide-extension (VS Code / Kiro IDE extension)
        ├── package.json      # Workspace manifest; the .vsix ships a staged copy named kiro-shorts
        ├── tsconfig.json     # Host, recorder, shared and tests; tsconfig.webview.json for the webview
        ├── vite.host.config.ts      # Extension host bundle (CJS, vscode external)
        ├── vite.recorder.config.ts  # Hook recorder bundle (one self-contained .mjs)
        ├── vite.webview.config.ts   # Webview app bundle (React, lazy chunks, codicon font and CSS)
        ├── vitest.config.ts  # Node environment, vscode aliased to test/vscode-stub.ts
        ├── build/            # Packaging CLI (pack-vsix.ts, shipping-manifest.ts), compiled with tsc
        ├── media/            # Activity Bar icon (kiro-shorts.svg)
        ├── src/
        │   ├── extension.ts  # activate(): commands, Reels view, story engine, shorts, status bar, one-time reveal
        │   ├── shared/       # Episode, story, storyboard, settings contracts and host<->webview messages (no Node, no DOM)
        │   ├── hooks/        # Hook file content and install/remove per scope
        │   ├── recorder/     # Node hook recorder run by Kiro hooks
        │   ├── host/         # vscode layer: Reels view, status bar, watcher, setup flow, settings, shorts, redaction for the UI
        │   │   ├── story/    # Pure story model: grouping, completion, worth, story diff, story cards
        │   │   ├── narrator/ # Kiro CLI detection and runs, digest, prompt, storyboard and scene checks, template narrator, short store
        │   │   ├── channel/  # Channel panel, entries, folder keys, watched store, editor layout
        │   │   ├── chat/     # Narrate in Kiro chat: clipboard prompt, reply-file requests and polling
        │   │   └── lm/       # IDE language models (vscode.lm): model check and narrator requests
        │   └── webview/      # React webview app (DOM only): setup screen, feed, rail, drawer
        │       ├── channel/  # Channel page: filters, thumbnail grid, large player, play queue, fullscreen
        │       ├── reel/     # Story composition with animated shots and captions (reel-rendering.md applies here)
        │       └── audio/    # Speech with persona prosody, Web Audio music bed and sound effects
        └── test/             # Vitest tests; test/webview/ opts into jsdom; test/fixtures/ holds synthetic episodes
```

Key paths:

- `packages/core-parser`: the shared, UI-independent parsing package.
- `packages/reel-player`: the shared reel player and reel compositions, used by both apps.
- `packages/scene-script`: the scene language (schema, validator, fallback, prompt vocabulary). `.kiro/steering/scene-language.md` is loaded automatically for files matching `packages/scene-script/**` and `packages/reel-player/src/reels/animated/**`.
- `apps/web-studio`: the browser studio app.
- `apps/ide-extension`: the IDE extension for Kiro IDE and VS Code with the Kiro extension. `.kiro/steering/ide-extension.md` is loaded automatically for files matching `apps/ide-extension/**`.
- `packages/reel-player/src/reels/`: the Reels_Directory. Reel composition code lives here, and `.kiro/steering/reel-rendering.md` is loaded automatically for files matching `packages/reel-player/**` and `apps/ide-extension/src/webview/reel/**`.
- `.kiro/steering/`: steering files that Kiro loads as agent guidance.

## Package responsibilities

### packages/core-parser

`@kiro-shorts/core-parser` owns UI-independent parsing of git diffs and `.kiro/` artifacts (specs, steering, hooks, workflows), including secret redaction. It turns raw repository input into typed, redacted data that apps consume.

- No React, DOM, Vite, or other browser or UI framework dependencies. Runtime dependencies must be free of browser and UI framework code.
- Pure and deterministic: identical input produces identical output. No wall-clock time, no unseeded randomness.
- Secret redaction lives here and only here. Redaction runs before any content reaches Shiki, `@kiro-shorts/reel-player`, or the Narrator.
- Public API is exported from `src/index.ts`. Consumers import named symbols from `@kiro-shorts/core-parser`, never deep paths into `src/` or `dist/`.

### packages/reel-player

`@kiro-shorts/reel-player` owns reel playback and the reel compositions that both apps render. It is source-only: its `exports` point at `src/index.ts`.

- `src/player/`: the player runtime (frame clock, `<Player>`, `<Thumbnail>`, `<Sequence>`, `interpolate`, frame context hooks). Only this folder may use `requestAnimationFrame` or `performance.now`.
- `src/reels/`: the reel compositions, Scene views, code preparation, and the Shiki highlighter. They are pure functions of the frame and their input props.
- `src/reels/animated/`: `AnimatedShot`, the interpreter of one scene-script shot, and its procedural SVG library (`sets/`, `cast/`, `props/`, `effects/`, seeded `rng.ts`, `motion.ts`, `camera.ts`). It follows `reel-rendering.md` and `scene-language.md`.
- Depends on `@kiro-shorts/core-parser` for its types and on `@kiro-shorts/scene-script`, and consumes only redacted content. It imports nothing from `apps/`.

### packages/scene-script

`@kiro-shorts/scene-script` owns the scene language: the versioned `SceneScript` schema and vocabulary, the strict validator, the deterministic fallback script and the prompt vocabulary lines. It is source-only (`exports` point at `src/index.ts`) and has zero runtime dependencies.

- Pure and deterministic, with no Node, DOM or React imports, so the extension host, the webview message guards (through `apps/ide-extension/src/shared/`) and reel-player can all import it.
- Validators never throw and fail closed. The caller passes its own text check (the extension passes "secret redaction leaves it unchanged"); the package does not depend on core-parser.
- Imports nothing from `apps/` or from other packages.

### packages/narrator-voice

`@kiro-shorts/narrator-voice` is the private Node tool for the narrated showcase. It is not part of the layout tree above because it is never shipped.

- Owns the git and `.kiro/` reader (`src/repo-input.ts`) shared by the showcase export and the web-studio Self_Feed build plugin.
- Exports `showcase/feed.json`, checks that `showcase/storyboard.json` (written by the `reel-director` agent) changed nothing but narrated-only fields, and voices it with Kokoro into `apps/web-studio/src/showcase/narrated-feed.json` and `apps/web-studio/public/showcase/audio/`.
- Kokoro is imported only in `src/voice.ts`. web-studio may import this package only from its Node-side `build/` folder, never from `src/`.

### packages/tts-runner

`@kiro-shorts/tts-runner` is the private Node child-process runner of the IDE extension's opt-in neural English voice (`src/runner.mjs`, `src/ort-web-shim.mjs`, plain ESM, no build step). It is not in the layout tree above and imports nothing from the workspace.

- Runs HeadTTS English G2P and Kokoro q8 on onnxruntime-web WebAssembly (no native binary). Nothing imports it: `apps/ide-extension/build/stage-extras.ts` copies it, with the few HeadTTS and onnxruntime-web files it loads, into the `.vsix` `tts/` folder.
- Its dependencies (`@met4citizen/headtts`, which also pulls transformers.js and sharp into the workspace install, and `onnxruntime-web`) never enter a bundle or the `.vsix` as packages. Model files are downloaded by the extension host, never committed.

### apps/web-studio

`@kiro-shorts/web-studio` owns the browser studio and reel rendering in the browser.

- The studio UI: choosing an input source (this repository, the demo feed, or a feed file picked from disk), previewing, and controlling playback.
- Reel rendering through `<Player>` and `<Thumbnail>` from `@kiro-shorts/reel-player`. The compositions live in that package, not in `apps/web-studio/src/`.
- Consumes only redacted content produced by `core-parser`. Reel code never parses raw diffs or performs redaction itself.

### apps/ide-extension

`@kiro-shorts/ide-extension` owns the IDE extension: the extension host code, the hook recorder that Kiro hooks run, the Reels webview view in the Activity Bar and the channel page in the editor area.

- The extension host (`src/extension.ts`, `src/host/`) registers the commands, installs the episode hooks, watches `.kiro/episodes/`, groups episodes into stories (`src/host/story/`), has shorts narrated through the user's Kiro CLI, Kiro chat (`src/host/chat/`), an IDE language model (`src/host/lm/`) or the template narrator (`src/host/narrator/`), serves the channel page (`src/host/channel/`), and posts story cards, shorts and channel entries to the webviews.
- The hook recorder (`src/recorder/`) is bundled into one Node script that the hooks copy into a workspace. It records episodes locally and prints nothing.
- The webview (`src/webview/`) renders the setup screen, the story feed and the shorts with the same libraries and versions as web-studio; `src/webview/channel/` is the channel page (a lazy chunk); `src/webview/audio/` plays speech, music and effects.
- Consumes only redacted content: prompt text and paths pass core-parser redaction in the recorder and again in the host before any `postMessage`.
- Must not import from `apps/web-studio`, not even its build output. Reel reuse goes through `packages/reel-player`, which both apps depend on.

## Dependency direction

Apps depend on packages, and packages depend on no app.

- `apps/web-studio` and `apps/ide-extension` may depend on `@kiro-shorts/core-parser` and `@kiro-shorts/reel-player` through the `workspace:*` protocol; `apps/ide-extension` and `packages/reel-player` also depend on `@kiro-shorts/scene-script`.
- An app never imports from another app. Code that two apps share moves into a package first.
- `packages/core-parser` must not import from, or declare a dependency on, anything under `apps/`.
- A package may depend on another package only if that does not create a cycle.
- Shared logic needed by more than one app belongs in a package under `packages/`, not copied between apps.

pnpm runs recursive scripts in topological order, so this direction is also what guarantees `core-parser` builds before `web-studio`.

## File size rule

Every Source_File (any `.ts` or `.tsx` file under a package's `src/` directory) contains 250 lines or fewer.

- When a Source_File approaches 250 lines, split it into focused modules, each with one clear responsibility, before adding more code.
- Prefer a small folder of focused modules with an `index.ts` that re-exports the public surface over one large file.
- Do not work around the limit with dense formatting or by moving unrelated code into a "utils" grab bag.
- Steering files under `.kiro/steering/` follow the same 250-line limit.

## Naming convention

- Plain TypeScript modules use kebab-case file names with a `.ts` extension, for example `clamp-frame.ts` or `diff-parser.ts`.
- React components use PascalCase file names with a `.tsx` extension, matching the component name, for example `App.tsx`.
- Entry modules keep their conventional names: `index.ts` for a package's public entry, `main.tsx` for the web studio entry.
- Exported functions and variables use camelCase (`clampFrame`), constants use UPPER_SNAKE_CASE (`CORE_PARSER_NAME`), and types and components use PascalCase.
- Package names use the `@kiro-shorts/` scope with a kebab-case suffix, and the folder name matches the suffix (`packages/core-parser` is `@kiro-shorts/core-parser`).
- One exception: VS Code manifests reject scoped names, so the `.vsix` of `@kiro-shorts/ide-extension` ships a staged manifest named `kiro-shorts` (extension id `savhascelik.kiro-shorts`). The workspace name stays `@kiro-shorts/ide-extension`.

## Test file location convention

Test files use the `*.test.ts` or `*.test.tsx` suffix. Property-based tests written with fast-check use the `*.property.test.ts` suffix.

- `packages/core-parser`: tests go under `test/`, not next to the source. A test file is named after the module it covers, for example `test/clamp-frame.test.ts` and `test/clamp-frame.property.test.ts` for `clampFrame`.
- `packages/core-parser/test/workspace/`: workspace invariant tests that read repository files (manifests, tsconfig files, steering front-matter and content).
- `packages/reel-player`: tests go under `test/` (`test/player/`, `test/reels/`, `test/reels/animated/`, `test/guards/`) and run under Vitest's jsdom environment; the source guard opts into Node with a `// @vitest-environment node` docblock.
- `packages/scene-script`: tests go under `test/` and run in the Node environment.
- `apps/web-studio`: tests sit next to their source as `*.test.tsx`, for example `src/App.test.tsx` beside `src/App.tsx`. They run under Vitest's jsdom environment.
- `apps/ide-extension`: tests go under `test/` and run in the Node environment, with `vscode` aliased to `test/vscode-stub.ts`. Webview tests live in `test/webview/` and opt into jsdom with a `// @vitest-environment jsdom` docblock.
- Every test command runs Vitest in single-run mode (`vitest run`), never watch mode.
