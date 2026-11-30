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
- **jsdom** backs the Vitest `jsdom` environment in `apps/web-studio`. Any non-default Vitest environment must have its backing package declared as an exact pinned devDependency of the same package.
- **`@remotion/player`** is the reel playback library. Reel compositions are mounted and controlled in the web studio with `@remotion/player`.
- **`@shikijs/magic-move`** with **Shiki** is the code token transition library. Shiki tokenizes code; `@shikijs/magic-move` animates token transitions between code steps.

`@remotion/player`, `remotion`, `@shikijs/magic-move`, and Shiki are installed as exact pinned runtime dependencies of `apps/web-studio`. `remotion` stays at the same version as `@remotion/player`, because reel compositions import `useCurrentFrame`, `interpolate`, and `Sequence` from it. `apps/web-studio` declares no `fast-check` dependency.

## Pinned versions

| Package | Version | Where |
| --- | --- | --- |
| pnpm (`packageManager`) | `10.9.0` | root |
| node (`engines.node`) | `>=20.19.0` | root |
| typescript | `7.0.2` | root devDependency |
| @types/node | `20.19.43` | root devDependency |
| react | `19.3.1` | web-studio dependency |
| react-dom | `19.3.1` | web-studio dependency |
| @remotion/player | `4.0.547` | web-studio dependency |
| remotion | `4.0.547` | web-studio dependency |
| @shikijs/magic-move | `4.6.0` | web-studio dependency |
| shiki | `4.6.0` | web-studio dependency |
| vite | `8.4.0` | web-studio devDependency |
| @vitejs/plugin-react | `6.3.0` | web-studio devDependency |
| vitest | `4.1.12` | core-parser and web-studio devDependency |
| jsdom | `29.1.1` | web-studio devDependency |
| @types/react | `19.3.3` | web-studio devDependency |
| @types/react-dom | `19.3.0` | web-studio devDependency |
| fast-check | `4.11.0` | core-parser devDependency |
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
