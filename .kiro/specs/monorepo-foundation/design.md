# Design Document

## Overview

This design specifies the monorepo foundation for **kiro-shorts**: the pnpm workspace, the root manifest and shared TypeScript base configuration, two skeleton packages (`packages/core-parser` and `apps/web-studio`), the MIT `LICENSE`, the `.gitignore`, and four `.kiro/steering/` files.

The goal is a workspace that a contributor can clone and, in one pass, `pnpm install`, `pnpm typecheck`, `pnpm build`, and `pnpm test` — all exiting `0` — before any feature code exists. Everything here is scaffolding: `core-parser` exports one tiny, pure, typed helper exercised by a single fast-check property test, and `web-studio` is a minimal React 19 + Vite app that imports that helper and mounts a React root. No diff parsing, `.kiro/` artifact parsing, secret redaction, reel rendering, CLI, or Narrator code is implemented here; those steering files *document* that future design, but the only redaction/rendering artifacts in this spec are the steering docs themselves.

### Research summary: version pinning

Requirement 2.3 fixes the minimum Node.js major version at **20**, and Requirement 10.6 requires exact pinned versions. I verified current stable versions against the npm registry and checked each tool's `engines`/`peerDependencies` so the pinned set is internally consistent on Node 20. The Node 20 floor forced two deliberate downgrades, one for Vitest and one for jsdom:

- **Vitest is pinned to `4.1.12`, not the latest `5.1.2`.** Vitest 5 declares `engines.node` `^22.12.0 || ^24 || >=26`, which drops Node 20 and would contradict Requirement 2.3. Vitest `4.1.12` declares `^20.0.0 || ^22.0.0 || >=24.0.0`, so it keeps the Node 20 floor. This is the single most important compatibility decision in the foundation.
- **Vite `8.4.0`** is current stable; **`@vitejs/plugin-react@6.3.0`** (current stable) declares `peerDependencies.vite: ^8.0.0`, so the Vite major is pinned to 8 to satisfy the plugin. Both declare `engines.node` `^20.19.0 || >=22.12.0`.
- Because Vite 8 and the React plugin require Node **20.19+**, `engines.node` is set to `>=20.19.0`. That still names major 20 as the minimum (Requirement 2.3) while being honest about the patch floor the toolchain needs.
- **TypeScript `7.0.2`** is current stable (the Go-native `tsc`, same CLI and package name). TS 7 changes some defaults and removes long-deprecated options (`moduleResolution: node10`, `baseUrl`, `outFile`, `target: es5`), so the base config avoids all of those and sets the required options explicitly rather than relying on defaults. Reference: [Announcing TypeScript 7.0](https://daily.dev/posts/announcing-typescript-7-0-leoc6kxvq) and the migration notes on new defaults ([dev.to](https://dev.to/extensionbooster/typescript-7-migration-4-tsconfig-errors-and-their-fixes-1c7m)). Content was rephrased for compliance with licensing restrictions.
- **`@types/node` is pinned to `20.19.43`** (the 20.x line) to match the Node 20 floor rather than advertising newer runtime APIs. It also satisfies Vitest 4.1.12's optional peer range `^20.0.0 || ^22.0.0 || >=24.0.0`.
- **jsdom is pinned to `29.1.1`, not the latest `31.0.1`.** The web-studio mount test needs a DOM, and Vitest lists `jsdom` only as an *optional* peer, so it must be declared explicitly. jsdom 30.x and 31.x declare `engines.node` `^22.22.2 || ^24.15.0 || >=26.0.0`, which drops Node 20. jsdom `29.1.1` (latest 29.x) declares `^20.19.0 || ^22.13.0 || >=24.0.0`, keeping the Node 20.19 floor while also covering Node 24. Same reasoning as the Vitest downgrade.
- **No `@testing-library/react`.** The mount test uses `createRoot` from `react-dom/client` and `act` from `react` directly, so no extra test library is added. If a later spec adopts Testing Library, it must be added with an exact pin.

#### pnpm 10.9.0 compatibility

`packageManager` is pinned to exactly `pnpm@10.9.0` to match the contributor environment (pnpm 10.9.0 on Node 24.19.0, Windows/PowerShell). Because pnpm 10 enables `manage-package-manager-versions` by default, a contributor on a different pnpm version is switched to 10.9.0 automatically, so the pin is enforced rather than advisory. pnpm 10.9.0 declares `engines.node >=18.12`. Every pnpm feature this design relies on is available in 10.9.0:

- **`workspace:*` protocol**: supported since pnpm 5.
- **Topological ordering in `pnpm -r run`**: the default for recursive runs (sorted by workspace dependency graph) well before v10.
- **`pnpm-workspace.yaml` `packages:` globs**: core workspace feature.
- **`pnpm install --frozen-lockfile`**: supported, and the default in CI. The lockfile is `pnpm-lock.yaml` with `lockfileVersion: '9.0'`.

The design deliberately avoids newer or version-sensitive pnpm features: no catalogs, no settings in `pnpm-workspace.yaml` beyond `packages:`, and no `onlyBuiltDependencies` / `allowBuilds` configuration. One pnpm 10 behavior does matter. pnpm 10 blocks dependency lifecycle scripts by default. I checked the pinned toolchain (`typescript@7.0.2`, `vite@8.4.0` and its `rolldown`/`lightningcss` deps, `jsdom@29.1.1`) and none needs an install script. TS 7 and rolldown ship native binaries through platform-specific `optionalDependencies`, and Vite 8 no longer depends on esbuild. So no build-script allowlist is needed. If `pnpm install` ever reports "Ignored build scripts", add a `pnpm.onlyBuiltDependencies` array to the Root_Manifest (supported in 10.9.0) rather than a newer workspace-level setting.

#### Node 24 compatibility

`engines.node` stays `>=20.19.0` (Node 20 minimum, Requirement 2.3), and Node 24.19.0 satisfies it. Every pinned tool's `engines.node` also accepts Node 24:

| Tool | Declared `engines.node` | Node 20.19 | Node 24.19 |
| --- | --- | --- | --- |
| pnpm 10.9.0 | `>=18.12` | yes | yes |
| typescript 7.0.2 | `>=16.20.0` | yes | yes |
| vite 8.4.0 | `^20.19.0 \|\| >=22.12.0` | yes | yes |
| @vitejs/plugin-react 6.3.0 | `^20.19.0 \|\| >=22.12.0` | yes | yes |
| vitest 4.1.12 | `^20.0.0 \|\| ^22.0.0 \|\| >=24.0.0` | yes | yes |
| jsdom 29.1.1 | `^20.19.0 \|\| ^22.13.0 \|\| >=24.0.0` | yes | yes |
| fast-check 4.11.0 | `>=12.17.0` | yes | yes |

CI should run the smoke suite on both Node 20.19.x (the floor) and Node 24.x (the contributor environment).

Pinned version matrix:

| Package | Version | Scope |
| --- | --- | --- |
| pnpm (`packageManager`) | `10.9.0` | root |
| node (`engines.node`) | `>=20.19.0` | root |
| typescript | `7.0.2` | root devDependency |
| react | `19.3.1` | web-studio dependency |
| react-dom | `19.3.1` | web-studio dependency |
| vite | `8.4.0` | web-studio devDependency |
| @vitejs/plugin-react | `6.3.0` | web-studio devDependency |
| vitest | `4.1.12` | core-parser + web-studio devDependency |
| fast-check | `4.11.0` | core-parser devDependency |
| @types/react | `19.3.3` | web-studio devDependency |
| @types/react-dom | `19.3.0` | web-studio devDependency |
| jsdom | `29.1.1` | web-studio devDependency (Vitest DOM environment) |
| @types/node | `20.19.43` | root devDependency (shared) |

Versions are current as of this writing. The implementer should re-run `pnpm outdated` at build time and keep every entry exact (no `^`/`~`). Any upgrade must keep the Node 20.19 floor: Vitest 5 and jsdom 30+ are excluded for that reason.

## Architecture

The workspace is a two-tier pnpm monorepo. Apps depend on packages; packages never depend on apps. The only workspace link is `web-studio → core-parser`.

```mermaid
graph TD
  subgraph Workspace["kiro-shorts workspace (root)"]
    RM["package.json (private, scripts fan-out)"]
    WS["pnpm-workspace.yaml (packages/*, apps/*)"]
    TB["tsconfig.base.json (strict)"]
    LIC["LICENSE (MIT)"]
    GI[".gitignore"]
    subgraph Steering[".kiro/steering/"]
      SP["product.md (always)"]
      ST["tech.md (always)"]
      SS["structure.md (always)"]
      SR["reel-rendering.md (fileMatch: apps/web-studio/src/reels/**)"]
    end
    subgraph Pkgs["packages/"]
      CP["@kiro-shorts/core-parser<br/>src/index.ts (pure, UI-free)"]
    end
    subgraph Apps["apps/"]
      WSP["@kiro-shorts/web-studio<br/>React 19 + Vite"]
    end
  end
  WSP -->|workspace: dependency| CP
  CP -.extends.-> TB
  WSP -.extends.-> TB
  WSP -.import named symbol.-> CP
  SR -.fileMatchPattern targets.-> WSP
```

### Script fan-out and build ordering

Root scripts delegate to pnpm's recursive runner, which executes in **topological order** by default. Because `web-studio` declares a `workspace:` dependency on `core-parser`, pnpm builds `core-parser` first, satisfying Requirement 6.2 without any hand-ordered script.

- `build` → `pnpm -r run build`
- `typecheck` → `pnpm -r run typecheck`
- `test` → `pnpm -r run test`

`pnpm -r run <name>` runs the script only in packages that define it and skips the rest (Requirement 2.4). This behavior and the topological default are both present in the pinned pnpm 10.9.0. All scripts are cross-platform: they use pnpm/tsc/vite/vitest executables and the `&&` operator, which pnpm's script runner honors on both PowerShell (via cmd on Windows) and POSIX shells. No shell-specific syntax (no `rm`, `cp`, `&&`-only-bash constructs, env-var interpolation) is used.

### Determinism boundary (documented, not implemented)

The steering files encode the product's determinism and redaction contract so future specs inherit it: Deterministic_Mode is default and makes zero LLM calls; redaction masks secrets before any content reaches Shiki, `@remotion/player`, or the Narrator; the Narrator is a native Kiro subagent writing a local Storyboard_JSON with zero external API keys. None of that logic ships in this foundation.

## Components and Interfaces

### Root workspace files

- **`pnpm-workspace.yaml`** — `packages:` list containing `packages/*` and `apps/*`, and no other keys (keeps it compatible with pnpm 10.9.0).
- **`package.json`** (Root_Manifest) — `name: kiro-shorts`, `private: true`, `license: MIT`, `packageManager: pnpm@10.9.0`, `engines.node: >=20.19.0`, `type: module`, scripts `build`/`typecheck`/`test` (fan-out), and devDependencies `typescript@7.0.2`, `@types/node@20.19.43`.
- **`tsconfig.base.json`** (Base_TSConfig) — shared `compilerOptions` extended by every package (see Data Models).
- **`LICENSE`** — full OSI MIT text with `Copyright (c) 2026 kiro-shorts contributors`.
- **`.gitignore`** — `node_modules/`, `dist/`, `*.tsbuildinfo`, `.env*`, and a `!.env.example` negation.

### `packages/core-parser` (Core_Parser_Package)

The UI-independent home for future diff/artifact parsing and secret redaction. In foundation state it has **no runtime dependencies** (keeping it browser- and UI-framework-free per Requirement 4.4) and exports one pure helper.

`src/index.ts` public interface:

```ts
/**
 * Clamp a frame index into the valid range for a composition of
 * `totalFrames` frames. Foundation placeholder: a pure, deterministic
 * helper that later reel code can reuse. Ties kiro-shorts' frame-based
 * determinism to a single testable unit.
 *
 * @param frame - any integer (may be negative or out of range)
 * @param totalFrames - number of frames in the composition (>= 1)
 * @returns an integer in [0, totalFrames - 1]
 */
export function clampFrame(frame: number, totalFrames: number): number;

/** Package identifier, re-exported for the web studio to render. */
export const CORE_PARSER_NAME: "@kiro-shorts/core-parser";
```

`clampFrame` is the symbol exercised by the fast-check property test (Requirement 4.7) and imported by the web studio (Requirement 5.7, via `CORE_PARSER_NAME` rendered in the UI). Its contract: the result is always within `[0, totalFrames - 1]`, and applying it to an already-valid index is the identity (idempotence).

`package.json` interface: `name: @kiro-shorts/core-parser`, `type: module`, `license: MIT`, `exports`/`types` pointing at `dist/index.js` and `dist/index.d.ts`, scripts `build` (`tsc`), `typecheck` (`tsc --noEmit`), `test` (`vitest run`), devDependencies `vitest@4.1.12`, `fast-check@4.11.0`.

### `apps/web-studio` (Web_Studio_Package)

Minimal React 19 + Vite app. Interface surface:

- **`index.html`** (Web_Studio_HTML_Entry) — `<div id="root"></div>` and `<script type="module" src="/src/main.tsx"></script>`.
- **`src/main.tsx`** (Web_Studio_Entry_Module) — imports `createRoot` from `react-dom/client`, finds `#root`, and mounts `<App />`.
- **`src/App.tsx`** (Root_Component) — imports `CORE_PARSER_NAME` (and/or `clampFrame`) from `@kiro-shorts/core-parser` and renders it, proving the workspace import path works.
- **`src/reels/placeholder.ts`** (Reels_Directory module) — a placeholder export so `reel-rendering.md`'s `fileMatchPattern` targets an existing path.
- **`vite.config.ts`** — uses `defineConfig` from `vitest/config` (so the `test` key is typed), registers `@vitejs/plugin-react`, and sets `test.environment: 'jsdom'` (see Data Models). The `jsdom` package backing that environment is an explicit, exact-pinned devDependency.
- **`src/App.test.tsx`** — the jsdom mount test (see Testing Strategy). It uses only `react`, `react-dom/client`, and `vitest`, with no Testing Library.
- **`package.json`** — `name: @kiro-shorts/web-studio`, `private: true`, `type: module`, `license: MIT`, dependency `@kiro-shorts/core-parser: workspace:*`, `react@19.3.1`, `react-dom@19.3.1`; devDependencies `vite@8.4.0`, `@vitejs/plugin-react@6.3.0`, `vitest@4.1.12`, `jsdom@29.1.1`, `@types/react@19.3.3`, `@types/react-dom@19.3.0`; scripts `dev` (`vite`), `build` (`tsc --noEmit && vite build`), `typecheck` (`tsc --noEmit`), `test` (`vitest run`).

The `build` script runs `tsc --noEmit` first; because of `&&`, a type error short-circuits and Vite never runs, giving a non-zero exit (Requirements 5.11, 5.12).

### `.kiro/steering/` files

Four Markdown files, each ≤ 250 lines, each opening with a YAML front-matter block on line 1. `product.md`, `tech.md`, `structure.md` use `inclusion: always`; `reel-rendering.md` uses `inclusion: fileMatch` with `fileMatchPattern: "apps/web-studio/src/reels/**"`. Their prose content fulfills Requirements 9–13 (product vision, stack/commands, structure/modularity rules, and reel-rendering + secret-redaction rules).

## Data Models

### Base_TSConfig `compilerOptions`

```jsonc
{
  "compilerOptions": {
    "strict": true,                     // 3.1
    "noUncheckedIndexedAccess": true,   // 3.2
    "noImplicitOverride": true,         // 3.2
    "target": "ES2022",                 // 3.3 (>= ES2022)
    "module": "ESNext",                 // 3.3 (ESM)
    "moduleResolution": "bundler",      // TS7-safe (node10 removed)
    "declaration": true,                // 3.4
    "sourceMap": true,                  // 3.4
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "verbatimModuleSyntax": true
  }
}
```

Each package `tsconfig.json` sets `"extends": "../../tsconfig.base.json"` (depth-adjusted) and adds only package-specific options: `core-parser` sets `outDir: dist`, `rootDir: src`; `web-studio` sets `"jsx": "react-jsx"` (Requirement 5.8) plus `types`/`lib` for the DOM.

### Web studio Vite + Vitest config

```ts
// apps/web-studio/vite.config.ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom", // backed by the exact-pinned jsdom@29.1.1 devDependency
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
```

`core-parser` uses Vitest's default `node` environment and needs no DOM package. Invariant: every non-default Vitest `environment` value used by a package (`jsdom`, `happy-dom`) has its backing package declared as an exact-pinned devDependency of that same package.

### Steering front-matter model

```yaml
# product.md / tech.md / structure.md
---
inclusion: always
---

# reel-rendering.md
---
inclusion: fileMatch
fileMatchPattern: "apps/web-studio/src/reels/**"
---
```

The block MUST start on line 1, open and close with a line containing only `---`, and parse as valid YAML (Requirement 8.3).

### Manifest license invariant model

Three manifests participate in the foundation — root, `core-parser`, `web-studio` — and each declares `"license": "MIT"`, matching the `LICENSE` file (Requirement 7.3). This finite set is the domain of the license-consistency and exact-pin properties below.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Most of this foundation is config and file scaffolding (manifests, tsconfig, steering docs), which is validated with example-based assertions and CI smoke runs rather than generative testing. The properties below are the subset where a universally quantified statement adds value: invariants that must hold across the finite-but-growing sets of workspace manifests and steering files, plus the one genuinely generative property over `core-parser`'s pure helper. Each property is implemented by a single property-based test that enumerates (or, for Property 7, randomly generates) over its domain.

### Property 1: License consistency across all manifests

*For all* workspace `package.json` manifests (root, `core-parser`, `web-studio`, and any future package), the declared `license` field equals the string `"MIT"`, matching the `LICENSE` file.

**Validates: Requirements 2.1, 4.1, 5.1, 7.3**

### Property 2: All declared tool and dependency versions are exact

*For all* workspace manifests and *for all* entries in their `dependencies`, `devDependencies`, and `optionalDependencies` (excluding `workspace:` protocol entries), the version string is an exact semver with no range prefix or wildcard (no `^`, `~`, `>`, `<`, `*`, `x`, or `latest`). This covers test-environment and optional-peer packages such as `jsdom` the same as any other dependency. Additionally, the Root_Manifest `packageManager` field matches `pnpm@<exact semver>` (currently `pnpm@10.9.0`).

**Validates: Requirements 2.2, 2.5, 4.5, 5.3, 5.4, 10.6**

### Property 3: Every skeleton tsconfig extends the base config

*For all* skeleton package `tsconfig.json` files, the `extends` field resolves to the workspace `tsconfig.base.json`.

**Validates: Requirements 3.5**

### Property 4: Every steering file declares the correct inclusion mode

*For all* steering files, the parsed front-matter inclusion mode matches its required mode: `product.md`, `tech.md`, and `structure.md` have `inclusion: always` as their only front-matter key; `reel-rendering.md` has `inclusion: fileMatch` together with `fileMatchPattern: "apps/web-studio/src/reels/**"`.

**Validates: Requirements 8.1, 8.2**

### Property 5: Every steering file has a structurally valid front-matter block

*For all* steering files, line 1 is exactly `---`, a subsequent line containing only `---` closes the block, and the text enclosed between them parses as valid YAML.

**Validates: Requirements 8.3**

### Property 6: Every steering file is within the line limit

*For all* steering files, the total line count is 250 or fewer.

**Validates: Requirements 8.4**

### Property 7: clampFrame stays in range and is idempotent

*For all* integers `frame` and all integers `totalFrames >= 1`, `clampFrame(frame, totalFrames)` returns a value in `[0, totalFrames - 1]`, and `clampFrame(clampFrame(frame, totalFrames), totalFrames) === clampFrame(frame, totalFrames)`.

**Validates: Requirements 4.2, 4.7**

## Error Handling

- **Type errors** — `typecheck` and the first stage of `build` run `tsc --noEmit`. TypeScript 7 reports the offending file path and line and exits non-zero; the `&&` in the web-studio `build` script short-circuits so Vite never runs on a failed typecheck (Requirements 5.12, 6.3).
- **Build ordering failures** — if `core-parser` fails to build, pnpm's topological recursive run aborts before `web-studio`, surfacing the upstream error first (Requirement 6.2).
- **Missing root DOM element** — `main.tsx` asserts that `document.getElementById("root")` is non-null before calling `createRoot`, throwing a clear error rather than passing `null` into React (Requirement 6 of spec 5 / createRoot contract).
- **Malformed steering front-matter** — not a runtime path; caught at test time by Properties 4 and 5 (invalid YAML or a missing/misplaced `---` fails the suite).
- **Install failures** — `pnpm install` on an incompatible Node version is rejected by `engines.node` with a clear message; CI uses `--frozen-lockfile` so lockfile drift fails loudly.
- **pnpm version mismatch** — a contributor running a pnpm other than 10.9.0 is switched to the pinned version by pnpm's package-manager version management. If that is disabled, the mismatch shows up as lockfile churn and fails `--frozen-lockfile` in CI.
- **Missing DOM environment package** — if `test.environment: 'jsdom'` is set but `jsdom` is not installed, Vitest fails immediately with a missing-dependency error. The explicit devDependency plus the environment-invariant example test (Testing Strategy) prevent this.
- **Redaction-failure contract (documented only)** — `reel-rendering.md` states that if redaction fails for a content segment, that segment is excluded rather than rendered unredacted. No redaction code exists in this foundation.

## Testing Strategy

The foundation is predominantly configuration and scaffolding, so property-based testing applies narrowly. Per the PBT guidance, config/manifest validation, file-content checks, UI mounting, and toolchain execution are **not** PBT candidates and are covered by example-based unit tests and CI smoke runs. One pure helper (`clampFrame`) is a true PBT candidate and carries the only generative property test.

### Property-based tests (fast-check, in `core-parser`)

- **Library**: `fast-check@4.11.0` (pinned). Property-based testing is not implemented from scratch.
- **Property 7 → one test** over `clampFrame`, generating random integers (including negatives, zero, and large magnitudes) and a `totalFrames` of `fc.integer({ min: 1 })`, asserting the range and idempotence invariants.
- **Configuration**: minimum **100 iterations** (`fc.assert(prop, { numRuns: 100 })`).
- **Tag**: each property test carries a comment `// Feature: monorepo-foundation, Property 7: clampFrame stays in range and is idempotent`.

Properties 1–6 are invariants over finite sets of files. They are implemented as data-driven tests that enumerate the set (manifests or steering files) and assert the invariant on each member. They live in a workspace-level test (runnable from `core-parser`'s Vitest, or a dedicated `tests/` project) that reads the repository files. Where a fast-check `constantFrom` generator over the file set is convenient, it is tagged the same way; otherwise a `describe.each`/`it.each` table is sufficient since the domain is finite and small.

### Example-based unit tests

- **tsconfig base** — assert each required `compilerOptions` value (Requirements 3.1–3.4) and `web-studio` `jsx: react-jsx` (5.8).
- **Manifests** — assert root `name`/`private`/`packageManager === "pnpm@10.9.0"`/`engines.node` (2.1–2.3), `core-parser` fields and `exports`/`types` (4.1, 4.3), `core-parser` has no runtime deps (4.4), `web-studio` fields, `workspace:` dependency, react majors (5.1–5.3), and `web-studio` devDependencies include `jsdom` (5.4, 5.13).
- **Test environment invariant** — read `apps/web-studio/vite.config.ts` and assert `test.environment` is `jsdom` and that `jsdom` is declared in `web-studio` `devDependencies`. Its exact pin is covered by Property 2.
- **pnpm workspace file** — assert `pnpm-workspace.yaml` contains only the `packages` key, guarding against settings that pnpm 10.9.0 might not support.
- **Static files** — `pnpm-workspace.yaml` globs (1.1), `.gitignore` patterns including `!.env.example` (1.4), `index.html` root element + module script (5.5), reels placeholder exists (5.9), `LICENSE` MIT text and copyright line (7.1, 7.2).
- **Steering content** — per-file presence checks for the required topics/phrases in Requirements 9–13 (product vision/inputs/determinism/Narrator/local-first; tech stack/commands; structure layout/dependency-direction/line-rule; reel-rendering aspect/composition/Remotion/Shiki/determinism and the secret-redaction categories and rules).
- **Web studio mount** — a jsdom render test (`src/App.test.tsx`, running under `environment: 'jsdom'`) that creates a `#root` element, mounts `App` with `createRoot` inside React 19's `act` (with `globalThis.IS_REACT_ACT_ENVIRONMENT = true`), and asserts that the `core-parser` symbol-derived text renders (Requirements 5.6, 5.7). It does not use `@testing-library/react`, so that package is not a dependency.
- **Build short-circuit** — a CI-only negative check that introduces a type error in a scratch fixture and asserts the `build` script exits non-zero and produces no `dist/` (Requirement 5.12).

### Integration / smoke (CI)

Run once each with pnpm 10.9.0, on a Node 20.19.x job (the floor) and a Node 24.x job (the contributor environment), asserting exit code `0` (or non-zero for negative cases). These are not unit tests:

- `pnpm install --frozen-lockfile` (1.2, 1.3)
- `pnpm typecheck` (6.1)
- `pnpm build` and assert `core-parser/dist` and `web-studio/dist` exist (5.11, 6.2)
- `pnpm test` (4.6, 5.13, 6.4)
- `pnpm --filter @kiro-shorts/web-studio dev` sanity (manual) and a type-error negative build (5.10, 6.3)

All `vitest` invocations use `vitest run` (single-run, non-watch) so no test command blocks CI.
