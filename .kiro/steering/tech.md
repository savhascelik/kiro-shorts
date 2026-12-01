---
inclusion: always
---

# Tech Stack

kiro-shorts is a TypeScript monorepo managed with pnpm workspaces. This file records the locked stack, the common commands, and the dependency rules every agent session must follow.

## Core toolchain

- **TypeScript** in **strict** mode. Every package extends the shared `tsconfig.base.json`, which enables `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `declaration`, and `sourceMap`, with `target: ES2022`, `module: ESNext`, and `moduleResolution: bundler`. TypeScript 7 removed `moduleResolution: node10`, `baseUrl`, `outFile`, and `target: es5`, so do not use them.
- **pnpm workspaces** with pnpm **10.9.0**, pinned in the root `package.json` `packageManager` field (`pnpm@10.9.0`). Workspace globs are `packages/*` and `apps/*`. Internal packages are linked with the `workspace:*` protocol.
- **Node.js 20** is the minimum supported major version. The root `engines.node` field is `>=20.19.0`, because Vite 8 and `@vitejs/plugin-react` need Node 20.19 or later. Node 24 is also supported.

## Libraries and frameworks

- **React 19** is the UI framework for `apps/web-studio`.
- **Vite** is the bundler and development server for `apps/web-studio`, with `@vitejs/plugin-react`.
- **Vitest** is the test runner for every package. Tests always run in single-run mode (`vitest run`), never in watch mode.
- **fast-check** is the property-based testing library, used with Vitest.
- **jsdom** backs the Vitest `jsdom` environment in `apps/web-studio`, in `packages/reel-player`, and in the webview tests of `apps/ide-extension`. Any non-default Vitest environment must have its backing package declared as an exact pinned devDependency of the same package.
- **`@kiro-shorts/reel-player`** is the reel playback library: our own MIT player in `packages/reel-player`. Its frame clock runs on `requestAnimationFrame` time and follows the `<audio>` element's `currentTime` while a narration track plays. Both apps mount and control reels with it.
- **`@shikijs/magic-move`** with **Shiki** is the code token transition library. Shiki tokenizes code; `@shikijs/magic-move` animates token transitions between code steps.

`@shikijs/magic-move`, Shiki, and `react` are installed as exact pinned runtime dependencies of `packages/reel-player`, at the same versions the apps use, so the bundles hold one copy of each. `@kiro-shorts/reel-player` is source-only: its `exports` point at `src/index.ts`, and its `build` and `typecheck` scripts run `tsc --noEmit`. `apps/web-studio` declares no `fast-check` dependency.

**`@kiro-shorts/scene-script`** (`packages/scene-script`) holds the scene language of animated shorts: schema, validator, deterministic fallback and prompt vocabulary. It is source-only like reel-player (`exports` point at `src/index.ts`, `build` and `typecheck` run `tsc --noEmit`), has zero runtime dependencies, and its tests run in the Node environment. `apps/ide-extension` and `packages/reel-player` depend on it through `workspace:*`.

## Pinned versions

| Package | Version | Where |
| --- | --- | --- |
| pnpm (`packageManager`) | `10.9.0` | root |
| node (`engines.node`) | `>=20.19.0` | root |
| typescript | `7.0.2` | root devDependency |
| @types/node | `20.19.43` | root devDependency |
| react | `19.3.1` | web-studio and reel-player dependency |
| react-dom | `19.3.1` | web-studio dependency, reel-player devDependency |
| @shikijs/magic-move | `4.6.0` | reel-player dependency |
| shiki | `4.6.0` | reel-player dependency |
| vite | `8.4.0` | web-studio and reel-player devDependency |
| @vitejs/plugin-react | `6.3.0` | web-studio and reel-player devDependency |
| vitest | `4.1.12` | core-parser, web-studio, reel-player and scene-script devDependency |
| jsdom | `29.1.1` | web-studio and reel-player devDependency |
| @types/react | `19.3.3` | web-studio and reel-player devDependency |
| @types/react-dom | `19.3.0` | web-studio and reel-player devDependency |
| fast-check | `4.11.0` | core-parser and scene-script devDependency |
| kokoro-js | `1.2.1` | narrator-voice dependency |
| vitest | `4.1.12` | narrator-voice devDependency |

### Excluded upgrades

These upgrades are excluded because they drop the Node 20 floor:

- **Vitest 5** declares `engines.node` `^22.12.0 || ^24 || >=26`. Stay on Vitest 4.x (`4.1.12`).
- **jsdom 30+** (30.x and 31.x) declare `engines.node` `^22.22.2 || ^24.15.0 || >=26.0.0`. Stay on jsdom 29.x (`29.1.1`).

Any upgrade must keep Node 20.19 as the minimum. Check a tool's `engines.node` and `peerDependencies` before bumping it.

## Common commands

Run these from the workspace root:

| Task | Command |
| --- | --- |
| Install dependencies | `pnpm install` |
| Build every package | `pnpm build` |
| Typecheck every package | `pnpm typecheck` |
| Run every test suite | `pnpm test` |
| Start the web studio dev server | `pnpm --filter @kiro-shorts/web-studio dev` |

- `pnpm build`, `pnpm typecheck`, and `pnpm test` fan out with `pnpm -r run <script>`. pnpm runs them in topological order, so `@kiro-shorts/core-parser` builds before `@kiro-shorts/web-studio`.
- `pnpm test` runs `vitest run` in each package: single-run, non-watch, and safe for CI.
- `pnpm typecheck` runs `tsc --noEmit` in each package.
- The web-studio `build` script is `tsc --noEmit && vite build`, so a type error stops the build before Vite runs.
- `pnpm --filter @kiro-shorts/web-studio dev` starts the Vite development server for the web studio.
- In CI, use `pnpm install --frozen-lockfile`.

## Dependency rules

- New dependencies are added with **exact pinned versions**. No `^`, `~`, `>`, `<`, `*`, `x`, or `latest` ranges. Use `pnpm add --save-exact <name>@<version>` (or `-E`).
- Internal packages use the `workspace:*` protocol, which is the only allowed non-exact specifier.
- `@kiro-shorts/core-parser` has no runtime dependencies on browser or UI framework packages. It must stay UI-independent.
- Prefer well-known, actively maintained packages. Verify the package name before adding it.
- Keep `pnpm-workspace.yaml` limited to the `packages:` key. Do not add catalogs or other workspace-level settings.
- pnpm 10 blocks dependency lifecycle scripts by default. If `pnpm install` reports "Ignored build scripts", add the package to a `pnpm.onlyBuiltDependencies` array in the root `package.json`.

## Cross-platform scripts

Scripts must work on Windows PowerShell and POSIX shells. Use only pnpm, tsc, vite, and vitest executables chained with `&&`. Do not use shell-specific commands such as `rm` or `cp`, or environment variable interpolation.

The one exception is `node <file>.js`, allowed only to run a package's own compiled CLI from its `dist/` folder, as the `@kiro-shorts/narrator-voice` `showcase:*` scripts do.

## Narrator voice tool

`packages/narrator-voice` (`@kiro-shorts/narrator-voice`) is a private, unpublished Node tool. It exports the showcase feed, checks the `reel-director` storyboard, and synthesizes narration with `kokoro-js` (Kokoro-82M, `q8`). It never enters the web-studio browser bundle; only its generated WAV files are committed. Its eSpeak NG dependency is GPL-3.0; see `packages/narrator-voice/THIRD_PARTY_NOTICES.md`. `onnxruntime-node`, `protobufjs`, and `sharp` are listed in `pnpm.onlyBuiltDependencies`.

| Task | Command |
| --- | --- |
| Build the tool and its dependencies | `pnpm --filter "@kiro-shorts/narrator-voice..." build` |
| Export `showcase/feed.json` | `pnpm --filter @kiro-shorts/narrator-voice showcase:export` |
| Check and voice the storyboard | `pnpm --filter @kiro-shorts/narrator-voice showcase:finalize` |

## IDE extension

`apps/ide-extension` (`@kiro-shorts/ide-extension`) is the extension for Kiro IDE and VS Code with the Kiro extension. Vite bundles it in three configs: the extension host (CJS, `vscode` external), the hook recorder (one self-contained ESM file), and the webview app. Everything is bundled, so the `.vsix` carries no `node_modules`.

| Package | Version | Where |
| --- | --- | --- |
| @types/vscode | `1.100.0` | ide-extension devDependency |
| @vscode/vsce | `3.9.2` | ide-extension devDependency |
| react, react-dom | `19.3.1` | ide-extension dependency (same as web-studio) |
| shiki, @shikijs/magic-move | `4.6.0` | bundled through `@kiro-shorts/reel-player` (no direct dependency) |
| @vscode/codicons | `0.0.45` | ide-extension dependency (CC-BY-4.0 font and CSS, copied into `dist/webview/`) |
| vite | `8.4.0` | ide-extension devDependency |
| @vitejs/plugin-react | `6.3.0` | ide-extension devDependency |
| vitest | `4.1.12` | ide-extension devDependency |
| jsdom | `29.1.1` | ide-extension devDependency |
| @types/react, @types/react-dom | `19.3.3`, `19.3.0` | ide-extension devDependency |

- The manifest declares `engines.vscode` `^1.100.0`. `@types/vscode` must not be newer than that floor, because vsce rejects a package whose types exceed `engines.vscode`.
- Excluded upgrade: `@vscode/vsce` 3.8.x and 4.x declare `engines.node` `>= 22`. Stay on 3.9.2, which declares `>= 20`.
- vsce 3.9.2's dependency ranges resolve the newest Azure SDK packages, which declare `engines.node` `>=22.0.0`. The root `pnpm.overrides` pins the newest versions that still allow Node 20: `@azure/identity` `4.13.1`, `@azure/abort-controller` `2.1.2`, `@azure/core-auth` `1.10.1`, `@azure/core-client` `1.10.2`, `@azure/core-rest-pipeline` `1.24.0`, `@azure/core-tracing` `1.3.1`, `@azure/core-util` `1.13.1`, `@azure/logger` `1.3.0` and `@typespec/ts-http-runtime` `0.3.6`. Each is inside vsce's declared ranges. Before bumping an override, check that `pnpm-lock.yaml` still has no `engines.node` floor above 20.
- `@vscode/vsce` pulls in `@vscode/vsce-sign` and `keytar`. Packaging needs neither signing nor the OS keychain, so both are listed in the root `pnpm.ignoredBuiltDependencies`. After changing that list, run `pnpm install --force` once; pnpm caches the old "Ignored build scripts" notice until then.
- The `package:vsix` script is `node dist/build/pack-vsix.js`, under the `node <file>.js` exception above. It stages a shipping manifest named `kiro-shorts` in `apps/ide-extension/dist/vsix-stage/` and calls the vsce `createVSIX` API.

| Task | Command |
| --- | --- |
| Build the extension | `pnpm --filter @kiro-shorts/ide-extension build` |
| Package the `.vsix` (after a build) | `pnpm --filter @kiro-shorts/ide-extension package:vsix` |

The `.vsix` is written to `dist/ide-extension/kiro-shorts-<version>.vsix` at the repository root. It is build output: never commit it, and never publish it from an agent session.

### Neural English voice (v0.5, opt-in)

- `packages/tts-runner` (`@kiro-shorts/tts-runner`, private) pins `@met4citizen/headtts` `1.4.0` (MIT) and `onnxruntime-web` `1.31.1` (MIT). The extension host runs it as a Node child process (`process.execPath` with `ELECTRON_RUN_AS_NODE=1`); the `.vsix` ships only the runner, six HeadTTS files (including the CMU dictionary), three onnxruntime-web files and the ES modules of onnxruntime-common (its import is rewritten to a relative path) in `tts/lib/` (about 17 MB raw, 4.5 MB zipped), no native binary.
- Model: `onnx-community/Kokoro-82M-v1.0-ONNX-timestamped` at revision `dd4401a9add81ac692d20e240d22ec9dda82cc29` (Apache-2.0), q8 (`onnx/model_quantized.onnx`, about 88 MiB), `tokenizer.json` and three voices, about 90 MB in all, downloaded once after the user's consent. The only network call of the extension; see `ide-extension.md`.
- The runner needs about 700 MB of RAM while it works and stops after a minute without jobs. `pnpm install` also installs transformers.js and sharp (LGPL libvips) because HeadTTS declares them; they are never bundled or shipped.

### Narration and audio in the extension (v0.2, v0.3)

- AI narration runs the user's own Kiro CLI (`kiro-cli chat --no-interactive`) as a child process of the extension host, with the user's login and credits. The extension bundles no LLM, telemetry or AI SDK package and never calls a model API itself; `test/source-guard.test.ts` rejects such package names and network APIs in `src/`.
- v0.3 exception: the extension may call the IDE's own `vscode.lm` API, and only after the user chose an IDE model (`lm:<id>`) on the setup screen and pressed Save. Listing the models (`selectChatModels`) runs only when the setup screen opens in a trusted window. "Narrate in Kiro chat" calls no API: it copies a prompt to the clipboard for the user to paste.
- v0.3 added no third-party dependency; `@kiro-shorts/scene-script` is a workspace package, and the animated shorts are drawn in code (SVG) with no image assets.
- Speech uses the webview's `speechSynthesis` with local OS voices only. Music and sound effects are generated in code with the Web Audio API (oscillators and seeded noise in `src/webview/audio/`); the `.vsix` ships no audio files.
- v0.2 added no dependency. A neural voice engine in the webview stays out of scope: the webview CSP forbids `wasm-unsafe-eval`, and the models are 80+ MB. v0.5 runs one in the extension host instead (section above).
