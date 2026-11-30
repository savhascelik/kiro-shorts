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
│   └── steering/             # Agent guidance: product.md, tech.md, structure.md, reel-rendering.md, ide-extension.md
├── packages/
│   └── core-parser/          # @kiro-shorts/core-parser
│       ├── package.json
│       ├── tsconfig.json     # extends ../../tsconfig.base.json
│       ├── src/
│       │   └── index.ts      # Public entry module (named, typed exports)
│       └── test/
│           ├── clamp-frame.test.ts
│           ├── clamp-frame.property.test.ts
│           └── workspace/    # Workspace invariant tests (manifests, tsconfig, steering)
└── apps/
    ├── web-studio/           # @kiro-shorts/web-studio (React 19 + Vite)
    │   ├── package.json
    │   ├── tsconfig.json     # extends ../../tsconfig.base.json, jsx: react-jsx
    │   ├── vite.config.ts    # Vite + Vitest config (jsdom test environment)
    │   ├── index.html        # Vite HTML entry with #root and module script
    │   └── src/
    │       ├── main.tsx      # Mounts <App /> with createRoot
    │       ├── App.tsx       # Root component
    │       ├── App.test.tsx  # Co-located jsdom mount test
    │       └── reels/        # Reel compositions (reel-rendering.md applies here)
    │           └── placeholder.ts
    └── ide-extension/        # @kiro-shorts/ide-extension (VS Code / Kiro IDE extension)
        ├── package.json      # Workspace manifest; the .vsix ships a staged copy named kiro-shorts
        ├── tsconfig.json     # Host, recorder, shared and tests; tsconfig.webview.json for the webview
        ├── vite.host.config.ts      # Extension host bundle (CJS, vscode external)
        ├── vite.recorder.config.ts  # Hook recorder bundle (one self-contained .mjs)
        ├── vite.webview.config.ts   # Webview app bundle (React, lazy Shiki chunks)
        ├── vitest.config.ts  # Node environment, vscode aliased to test/vscode-stub.ts
        ├── build/            # Packaging CLI (pack-vsix.ts, shipping-manifest.ts), compiled with tsc
        ├── src/
        │   ├── extension.ts  # activate(): commands, episode watcher, first-run prompt
        │   ├── shared/       # Episode contract and host<->webview messages (no Node, no DOM)
        │   ├── hooks/        # Hook file content and install/remove per scope
        │   ├── recorder/     # Node hook recorder run by Kiro hooks
        │   ├── host/         # vscode layer: panel, watcher, redaction for the UI, spike checks
        │   └── webview/      # React webview app (DOM only)
        └── test/             # Vitest tests; test/webview/ opts into jsdom
```

Key paths:

- `packages/core-parser`: the shared, UI-independent parsing package.
- `apps/web-studio`: the browser studio app.
- `apps/ide-extension`: the IDE extension for Kiro IDE and VS Code with the Kiro extension. `.kiro/steering/ide-extension.md` is loaded automatically for files matching `apps/ide-extension/**`.
- `apps/web-studio/src/reels/`: the Reels_Directory. Reel composition code lives here, and `.kiro/steering/reel-rendering.md` is loaded automatically for files matching `apps/web-studio/src/reels/**`.
- `.kiro/steering/`: steering files that Kiro loads as agent guidance.

## Package responsibilities

### packages/core-parser

`@kiro-shorts/core-parser` owns UI-independent parsing of git diffs and `.kiro/` artifacts (specs, steering, hooks, workflows), including secret redaction. It turns raw repository input into typed, redacted data that apps consume.

- No React, DOM, Vite, or other browser or UI framework dependencies. Runtime dependencies must be free of browser and UI framework code.
- Pure and deterministic: identical input produces identical output. No wall-clock time, no unseeded randomness.
- Secret redaction lives here and only here. Redaction runs before any content reaches Shiki, `@remotion/player`, or the Narrator.
- Public API is exported from `src/index.ts`. Consumers import named symbols from `@kiro-shorts/core-parser`, never deep paths into `src/` or `dist/`.

### packages/narrator-voice

`@kiro-shorts/narrator-voice` is the private Node tool for the narrated showcase. It is not part of the layout tree above because it is never shipped.

- Owns the git and `.kiro/` reader (`src/repo-input.ts`) shared by the showcase export and the web-studio Self_Feed build plugin.
- Exports `showcase/feed.json`, checks that `showcase/storyboard.json` (written by the `reel-director` agent) changed nothing but narrated-only fields, and voices it with Kokoro into `apps/web-studio/src/showcase/narrated-feed.json` and `apps/web-studio/public/showcase/audio/`.
- Kokoro is imported only in `src/voice.ts`. web-studio may import this package only from its Node-side `build/` folder, never from `src/`.

### apps/web-studio

`@kiro-shorts/web-studio` owns the browser studio and reel rendering.

- The studio UI: choosing an input source (local repository or a pasted public GitHub repository URL), previewing, and controlling playback.
- Reel rendering with `@remotion/player` and `@shikijs/magic-move`, under `apps/web-studio/src/reels/`.
- Consumes only redacted content produced by `core-parser`. Reel code never parses raw diffs or performs redaction itself.

### apps/ide-extension

`@kiro-shorts/ide-extension` owns the IDE extension: the extension host code, the hook recorder that Kiro hooks run, and the webview panel beside the editor.

- The extension host (`src/extension.ts`, `src/host/`) registers the commands, installs the episode hooks, watches `.kiro/episodes/`, and posts episodes to the webview.
- The hook recorder (`src/recorder/`) is bundled into one Node script that the hooks copy into a workspace. It records episodes locally and prints nothing.
- The webview (`src/webview/`) renders episodes and reels with the same libraries and versions as web-studio.
- Consumes only redacted content: prompt text and paths pass core-parser redaction in the recorder and again in the host before any `postMessage`.
- Must not import from `apps/web-studio`, not even its build output. Reel reuse goes through a future `packages/reel-player` package that both apps depend on.

## Dependency direction

Apps depend on packages, and packages depend on no app.

- `apps/web-studio` and `apps/ide-extension` may depend on `@kiro-shorts/core-parser` through the `workspace:*` protocol.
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
- `apps/web-studio`: tests sit next to their source as `*.test.tsx`, for example `src/App.test.tsx` beside `src/App.tsx`. They run under Vitest's jsdom environment.
- `apps/ide-extension`: tests go under `test/` and run in the Node environment, with `vscode` aliased to `test/vscode-stub.ts`. Webview tests live in `test/webview/` and opt into jsdom with a `// @vitest-environment jsdom` docblock.
- Every test command runs Vitest in single-run mode (`vitest run`), never watch mode.
