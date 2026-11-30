# Implementation Plan: Monorepo Foundation

## Overview

Build the kiro-shorts pnpm monorepo in TypeScript, bottom-up. First the root workspace files, then the `core-parser` package with `clampFrame`, then the `web-studio` React 19 + Vite app that imports it. After that comes the first install/build/typecheck/test checkpoint. Then the four steering files, and last the workspace-invariant tests that check the correctness properties and example assertions from the design. Every version listed in the design's pinned version matrix is written exactly (no `^`/`~`).

Workspace-level tests (Properties 1–6 and the file/manifest example tests) live in `packages/core-parser/test/workspace/`. They run under `core-parser`'s Vitest (`vitest run`), so the root `pnpm test` fan-out runs them with no extra workspace package. They read repository files through `node:fs` and use `@types/node` from the root.

## Tasks

- [x] 1. Create workspace root files
  - [x] 1.1 Create `pnpm-workspace.yaml` and `.gitignore`
    - `pnpm-workspace.yaml`: only a `packages:` key listing `packages/*` and `apps/*` (no catalogs or other settings, so it works with pnpm 10.9.0)
    - `.gitignore`: `node_modules/`, `dist/`, `*.tsbuildinfo`, `.env*`, then `!.env.example`
    - _Requirements: 1.1, 1.4_

  - [x] 1.2 Create root `package.json`
    - `name: kiro-shorts`, `private: true`, `license: MIT`, `type: module`, `packageManager: pnpm@10.9.0`, `engines.node: >=20.19.0`
    - Scripts: `build` → `pnpm -r run build`, `typecheck` → `pnpm -r run typecheck`, `test` → `pnpm -r run test`
    - devDependencies (exact): `typescript@7.0.2`, `@types/node@20.19.43`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 7.3_

  - [x] 1.3 Create `tsconfig.base.json`
    - Use exactly the `compilerOptions` from the design's Data Models section: `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `target: ES2022`, `module: ESNext`, `moduleResolution: bundler`, `declaration`, `sourceMap`, `esModuleInterop`, `skipLibCheck`, `forceConsistentCasingInFileNames`, `verbatimModuleSyntax`
    - Do not use options that TS 7 removed (`baseUrl`, `moduleResolution: node10`, `outFile`, `target: es5`)
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [x] 1.4 Create `LICENSE`
    - Full, unmodified OSI MIT License text with the line `Copyright (c) 2026 kiro-shorts contributors`
    - _Requirements: 7.1, 7.2_

- [x] 2. Implement the core-parser skeleton package
  - [x] 2.1 Create `packages/core-parser/package.json` and `tsconfig.json`
    - `package.json`: `name: @kiro-shorts/core-parser`, `type: module`, `license: MIT`, `types: ./dist/index.d.ts`, and `exports["."]` with a `"source": "./src/index.ts"` condition first, then `"types": "./dist/index.d.ts"` and `"default": "./dist/index.js"`. The `source` condition lets `web-studio` typecheck, test, and run dev before `core-parser` is built. Published consumers still resolve to `dist`.
    - Scripts: `build` → `tsc`, `typecheck` → `tsc --noEmit`, `test` → `vitest run`
    - No `dependencies`. devDependencies (exact): `vitest@4.1.12`, `fast-check@4.11.0`
    - `tsconfig.json`: `extends: ../../tsconfig.base.json`, `rootDir: src`, `outDir: dist`, `include: ["src"]`, `types: ["node"]`
    - _Requirements: 3.5, 4.1, 4.3, 4.4, 4.5, 7.3_

  - [x] 2.2 Implement `packages/core-parser/src/index.ts`
    - Export `clampFrame(frame: number, totalFrames: number): number`, which returns an integer in `[0, totalFrames - 1]`, and export `CORE_PARSER_NAME` typed as the literal `"@kiro-shorts/core-parser"`
    - Add a TSDoc comment that matches the design's interface. The function must be pure and must not import any UI or browser APIs.
    - _Requirements: 4.2, 4.4_

  - [x] 2.3 Write property test for `clampFrame`
    - File: `packages/core-parser/test/clamp-frame.property.test.ts`
    - **Property 7: clampFrame stays in range and is idempotent**
    - Use `fc.integer()` for `frame` and `fc.integer({ min: 1 })` for `totalFrames`. Assert the range and idempotence, with `numRuns: 100`.
    - Tag: `// Feature: monorepo-foundation, Property 7: clampFrame stays in range and is idempotent`
    - **Validates: Requirements 4.2, 4.7**

  - [x] 2.4 Write unit tests for `clampFrame` edge cases
    - File: `packages/core-parser/test/clamp-frame.test.ts`
    - Cover a negative frame → `0`, a frame at or past the end → `totalFrames - 1`, `totalFrames = 1` → `0`, and an in-range frame unchanged. Also assert the value of `CORE_PARSER_NAME`.
    - _Requirements: 4.2, 4.6_

- [x] 3. Implement the web-studio skeleton package
  - [x] 3.1 Create `apps/web-studio/package.json` and `tsconfig.json`
    - `package.json`: `name: @kiro-shorts/web-studio`, `private: true`, `type: module`, `license: MIT`
    - Scripts: `dev` → `vite`, `build` → `tsc --noEmit && vite build`, `typecheck` → `tsc --noEmit`, `test` → `vitest run`
    - dependencies: `@kiro-shorts/core-parser: workspace:*`, plus `react@19.3.1` and `react-dom@19.3.1` (exact)
    - devDependencies (exact): `vite@8.4.0`, `@vitejs/plugin-react@6.3.0`, `vitest@4.1.12`, `jsdom@29.1.1`, `@types/react@19.3.3`, `@types/react-dom@19.3.0`
    - `tsconfig.json`: `extends: ../../tsconfig.base.json`, `jsx: react-jsx`, `lib: ["ES2022", "DOM", "DOM.Iterable"]`, `customConditions: ["source"]`, `noEmit: true`, `include: ["src", "vite.config.ts"]`
    - _Requirements: 3.5, 5.1, 5.2, 5.3, 5.4, 5.8, 7.3_

  - [x] 3.2 Create Vite HTML entry, `src/main.tsx`, and `src/App.tsx`
    - `index.html`: `<div id="root"></div>` and `<script type="module" src="/src/main.tsx"></script>`
    - `src/main.tsx`: get `#root` and throw a clear `Error` if it is null, then mount `<App />` with `createRoot` from `react-dom/client`
    - `src/App.tsx`: import `CORE_PARSER_NAME` and `clampFrame` from `@kiro-shorts/core-parser` and render text derived from them, for example inside an accessible `<main>` landmark with a heading
    - _Requirements: 5.5, 5.6, 5.7_

  - [x] 3.3 Create `apps/web-studio/src/reels/placeholder.ts`
    - A named placeholder export so the `reel-rendering.md` `fileMatchPattern` points at a path that exists
    - _Requirements: 5.9_

  - [x] 3.4 Create `apps/web-studio/vite.config.ts`
    - Use `defineConfig` from `vitest/config` and register `@vitejs/plugin-react`
    - Set `resolve.conditions` to `["source", ...defaultClientConditions]` (from `vite`) so `core-parser` resolves to its source before it has been built
    - Set `test.environment: "jsdom"` and `test.include: ["src/**/*.test.{ts,tsx}"]`
    - _Requirements: 5.10, 5.11, 5.13_

  - [x] 3.5 Write the web-studio mount test
    - File: `apps/web-studio/src/App.test.tsx`
    - Set `globalThis.IS_REACT_ACT_ENVIRONMENT = true` (add a typed global declaration) and create a `#root` element. Mount `App` with `createRoot` inside `act` from `react`, assert that the text derived from `core-parser` renders, then unmount.
    - Use only `react`, `react-dom/client`, and `vitest`. Do not add `@testing-library/react`.
    - _Requirements: 5.6, 5.7, 5.13_

- [x] 4. Checkpoint: install, typecheck, build, and test the workspace
  - Run `pnpm install` (this creates `pnpm-lock.yaml`). Confirm there are no "Ignored build scripts" warnings and that `apps/web-studio/node_modules/@kiro-shorts/core-parser` is a workspace link.
  - Run `pnpm typecheck`, `pnpm build`, and `pnpm test` (single-run) from the root. All three must exit `0`, and the build must produce `packages/core-parser/dist` and `apps/web-studio/dist`.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 1.2, 1.3, 4.6, 5.11, 5.13, 6.1, 6.2, 6.4_

- [x] 5. Write the steering files
  - [x] 5.1 Create `.kiro/steering/product.md`
    - Front-matter on line 1: `---` / `inclusion: always` / `---`
    - Content: a local-first, MIT-licensed web and CLI studio. Inputs are local git commit diffs, `.kiro/` artifacts (specs, steering, hooks, workflows), and a pasted Public_Repo_URL, which is fetched only after the user explicitly pastes it and starts the fetch. Output is interactive 9:16 vertical code stories. Deterministic_Mode is the default and makes zero LLM calls. The Narrator is optional, opt-in, and works only on redacted content. It is a native Kiro subagent defined in `.kiro/agents/reel-director.md`, writes a local Storyboard_JSON file, needs zero external LLM API keys, and runs inside the user's Kiro session. Local-first data rule: repository content leaves the machine only through the user's own Kiro session when they explicitly invoke the Narrator on redacted content. Also cover target users and primary use cases.
    - 250 lines or fewer
    - _Requirements: 8.1, 8.3, 8.4, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11_

  - [x] 5.2 Create `.kiro/steering/tech.md`
    - Front-matter on line 1: `---` / `inclusion: always` / `---`
    - Content: strict TypeScript, pnpm workspaces (pnpm 10.9.0), Node 20 minimum (`>=20.19.0`), React 19, Vite, Vitest, fast-check, `@remotion/player`, and `@shikijs/magic-move` with Shiki
    - Commands: `pnpm install`, `pnpm build`, `pnpm typecheck`, `pnpm test` (runs `vitest run`, single-run), and `pnpm --filter @kiro-shorts/web-studio dev`
    - Rule: new dependencies are added with exact pinned versions. Also record that Vitest 5 and jsdom 30+ are excluded because they drop the Node 20 floor.
    - 250 lines or fewer
    - _Requirements: 8.1, 8.3, 8.4, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6_

  - [x] 5.3 Create `.kiro/steering/structure.md`
    - Front-matter on line 1: `---` / `inclusion: always` / `---`
    - Content: directory layout (`packages/core-parser`, `apps/web-studio`, `apps/web-studio/src/reels/`, `.kiro/steering/`). `core-parser` owns UI-independent parsing of diffs and `.kiro/` artifacts, including secret redaction. `web-studio` owns the browser studio and reel rendering. Dependency direction: apps depend on packages, and packages depend on no app. Every Source_File is 250 lines or fewer and is split into focused modules as it approaches the limit. Also state the file naming convention and test file location convention used in this plan: `core-parser` tests go under `test/`, and `web-studio` tests sit next to their source as `*.test.tsx`.
    - 250 lines or fewer
    - _Requirements: 8.1, 8.3, 8.4, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_

  - [x] 5.4 Create `.kiro/steering/reel-rendering.md`
    - Front-matter on line 1: `---` / `inclusion: fileMatch` / `fileMatchPattern: "apps/web-studio/src/reels/**"` / `---`
    - Rendering content: 9:16 with default width, height, and fps (for example 1080×1920 at 30 fps). Mounting and control through `@remotion/player`. Code steps converted to `@shikijs/magic-move` token transitions with a fixed Shiki theme and fixed grammars per reel. Deterministic_Mode gives identical frames for identical inputs. All timing comes from the frame number and input data; wall-clock time and unseeded randomness are disallowed.
    - Redaction content: every Secret is masked with the Redaction_Mask before Shiki, `@remotion/player`, or the Narrator sees it. List the categories: API keys, access and bearer tokens, `.env` values, connection-string passwords, and PEM private keys. A `.env` line keeps its name and only the value is masked. A PEM block is masked whole, header and footer included. Redaction is deterministic. A segment whose redaction fails is excluded. Redaction lives in `core-parser`, and reel code consumes only redacted content.
    - 250 lines or fewer
    - _Requirements: 8.2, 8.3, 8.4, 12.1, 12.2, 12.3, 12.4, 12.5, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7_

- [x] 6. Write workspace invariant and example tests (in `packages/core-parser/test/workspace/`)
  - [x] 6.1 Write shared workspace test helpers
    - File: `packages/core-parser/test/workspace/helpers.ts`
    - Resolve the repo root from `import.meta.url`. List the workspace manifests (root plus every `packages/*` and `apps/*` that has a `package.json`) and read them as JSON. List the steering files.
    - Add a front-matter reader. It checks that line 1 is `---`, finds the closing `---`, and parses the enclosed flat `key: value` YAML with a small strict parser that rejects malformed lines and strips surrounding quotes. This avoids adding a YAML dependency.
    - _Requirements: 8.3_

  - [x] 6.2 Write property test for license consistency
    - File: `test/workspace/license.property.test.ts`. Iterate over every discovered manifest and assert `license === "MIT"`.
    - **Property 1: License consistency across all manifests**
    - **Validates: Requirements 2.1, 4.1, 5.1, 7.3**

  - [x] 6.3 Write property test for exact version pins
    - File: `test/workspace/exact-pins.property.test.ts`. For every manifest and every entry in `dependencies`, `devDependencies`, and `optionalDependencies` that is not a `workspace:` entry, assert the value matches exact semver with no `^ ~ > < * x latest`. Also assert root `packageManager` matches `pnpm@<exact semver>` and equals `pnpm@10.9.0`.
    - **Property 2: All declared tool and dependency versions are exact**
    - **Validates: Requirements 2.2, 2.5, 4.5, 5.3, 5.4, 10.6**

  - [x] 6.4 Write property test for tsconfig inheritance
    - File: `test/workspace/tsconfig-extends.property.test.ts`. For each skeleton package `tsconfig.json`, assert that `extends`, resolved against the file's directory, equals `<root>/tsconfig.base.json`.
    - **Property 3: Every skeleton tsconfig extends the base config**
    - **Validates: Requirements 3.5**

  - [x] 6.5 Write property test for steering inclusion modes
    - File: `test/workspace/steering-inclusion.property.test.ts`. `product.md`, `tech.md`, and `structure.md` must have exactly `{ inclusion: "always" }`. `reel-rendering.md` must have `inclusion: "fileMatch"` and `fileMatchPattern: "apps/web-studio/src/reels/**"`.
    - **Property 4: Every steering file declares the correct inclusion mode**
    - **Validates: Requirements 8.1, 8.2**

  - [x] 6.6 Write property test for front-matter structure
    - File: `test/workspace/steering-frontmatter.property.test.ts`. For every steering file, line 1 is exactly `---`, a later line is exactly `---`, and the enclosed block parses without error.
    - **Property 5: Every steering file has a structurally valid front-matter block**
    - **Validates: Requirements 8.3**

  - [x] 6.7 Write property test for steering line limit
    - File: `test/workspace/steering-length.property.test.ts`. For every steering file, the line count is 250 or fewer.
    - **Property 6: Every steering file is within the line limit**
    - **Validates: Requirements 8.4**

  - [x] 6.8 Write example tests for config and manifests
    - File: `test/workspace/config.test.ts`
    - Base tsconfig: each required `compilerOptions` value. Web-studio: `jsx: react-jsx`.
    - Root manifest: `name`, `private`, `packageManager === "pnpm@10.9.0"`, `engines.node` minimum major 20, and the three fan-out scripts.
    - core-parser: fields, scripts, `exports`/`types` pointing to `dist`, and no `dependencies`.
    - web-studio: fields, scripts, the `build` script equal to `tsc --noEmit && vite build`, the `workspace:` dependency, React major 19, and `jsdom` present in devDependencies.
    - `vite.config.ts`: sets `environment: "jsdom"`.
    - `pnpm-workspace.yaml`: has only the `packages` key, with `packages/*` and `apps/*`.
    - _Requirements: 1.1, 2.1, 2.3, 2.4, 3.1, 3.2, 3.3, 3.4, 4.1, 4.3, 4.4, 5.1, 5.2, 5.3, 5.4, 5.8, 5.12, 5.13_

  - [x] 6.9 Write example tests for static files
    - File: `test/workspace/static-files.test.ts`
    - `.gitignore`: required patterns, including `!.env.example`. `index.html`: `id="root"` element and a module script pointing to `/src/main.tsx`. `src/main.tsx` uses `createRoot`. The reels placeholder exists. `LICENSE` contains the MIT text markers and the exact copyright line.
    - _Requirements: 1.4, 5.5, 5.6, 5.9, 7.1, 7.2_

  - [x] 6.10 Write example tests for steering content
    - File: `test/workspace/steering-content.test.ts`
    - Use `it.each` tables of required phrases and topics for each steering file, matched case-insensitively, as listed in Requirements 9–13
    - _Requirements: 9.1–9.11, 10.1–10.6, 11.1–11.6, 12.1–12.5, 13.1–13.7_

  - [x] 6.11 Write a typecheck-failure integration test
    - File: `test/workspace/typecheck-failure.test.ts`
    - Write a temporary fixture `.ts` file with a deliberate type error and a tsconfig that extends the base. Run the root-installed `tsc --noEmit -p <fixture>` with `node:child_process` `spawnSync`, passing args as an array. Assert a non-zero exit and that the output contains the fixture path and line number. Delete the fixture afterward.
    - _Requirements: 5.12, 6.3_

- [x] 7. Add CI workflow for the smoke suite
  - Create `.github/workflows/ci.yml` with a matrix over Node `20.19.x` and `24.x`. Set up pnpm 10.9.0, then run `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm build`, and `pnpm test`. Pin action versions.
  - _Requirements: 1.2, 6.1, 6.2, 6.4_

- [x] 8. Final checkpoint: full workspace verification
  - Run `pnpm install`, `pnpm typecheck`, `pnpm build`, and `pnpm test` from the root on the local Node 24 / pnpm 10.9.0 / PowerShell environment. All must exit `0`, including every workspace invariant test.
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 6.1, 6.2, 6.4_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP. Task 6.1's helpers exist only to support the optional tests in 6.2–6.11.
- The `source` export condition (2.1, 3.1, 3.4) fills a gap in the design. Without it, `web-studio` typecheck, test, and dev would resolve `core-parser` to a `dist/` that does not exist yet after a clean `pnpm install`, which would break Requirements 6.1 and 6.4. Packaged consumers still resolve to `dist`, so Requirement 4.3 holds.
- Front-matter parsing (6.1) uses a small strict flat-YAML parser to avoid a new dependency. If stricter YAML validation is wanted, add `yaml` as an exact-pinned `core-parser` devDependency instead.
- All test commands use `vitest run`. Never use watch mode.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4"] },
    { "id": 1, "tasks": ["2.1", "3.1"] },
    { "id": 2, "tasks": ["2.2", "3.3", "3.4"] },
    { "id": 3, "tasks": ["2.3", "2.4", "3.2"] },
    { "id": 4, "tasks": ["3.5"] },
    { "id": 5, "tasks": ["4"] },
    { "id": 6, "tasks": ["5.1", "5.2", "5.3", "5.4", "6.1"] },
    { "id": 7, "tasks": ["6.2", "6.3", "6.4", "6.5", "6.6", "6.7", "6.8", "6.9", "6.10", "6.11"] },
    { "id": 8, "tasks": ["7"] },
    { "id": 9, "tasks": ["8"] }
  ]
}
```
