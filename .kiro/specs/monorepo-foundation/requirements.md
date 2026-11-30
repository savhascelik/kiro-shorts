# Requirements Document

## Introduction

kiro-shorts is an MIT-licensed, local-first web and CLI studio that turns a repository's git commit diffs and `.kiro/` artifacts (specs, steering, hooks, workflows) into interactive 9:16 vertical code stories rendered with `@remotion/player` and `@shikijs/magic-move`. Input comes from a local repository or from a public GitHub repository URL that the user pastes into the web studio. The studio runs in a zero-LLM deterministic mode by default, with an optional Narrator: a native Kiro custom subagent (`.kiro/agents/reel-director.md`) that writes a local storyboard JSON file and requires zero external LLM API keys.

The stack is locked to TypeScript (strict), pnpm workspaces, React 19, Vite, Vitest, and fast-check.

This spec covers only the monorepo foundation: the pnpm workspace configuration, the root `package.json` and shared TypeScript base configuration, skeleton packages for `packages/core-parser` and `apps/web-studio` (a minimal React 19 + Vite app), the MIT `LICENSE`, and four Kiro steering files with correct front-matter and content.

Out of scope for this spec:

- Feature code: diff parsing, `.kiro/` artifact parsing, secret redaction logic, reel rendering, the CLI, and the Narrator. Skeleton packages contain only the minimal source needed for the workspace to install, build, typecheck, and test.
- Fetching public GitHub repositories from a pasted URL. The Product_Steering documents this input option; implementation belongs to a later spec.
- Creating the Reel_Director_Agent file `.kiro/agents/reel-director.md` and defining the Storyboard_JSON schema. The Product_Steering documents the Narrator design; the agent file belongs to a later spec.
- Adding `@remotion/player` and `@shikijs/magic-move` as dependencies. The Web_Studio_Package is ready for later mounting of `@remotion/player`; the design phase may add these dependencies early if needed.

## Glossary

- **Workspace**: The pnpm monorepo rooted at the repository root, defined by `pnpm-workspace.yaml`.
- **Root_Manifest**: The `package.json` file at the Workspace root.
- **Base_TSConfig**: The shared TypeScript configuration file `tsconfig.base.json` at the Workspace root that all packages extend.
- **Core_Parser_Package**: The workspace package located at `packages/core-parser`, published under the name `@kiro-shorts/core-parser`.
- **Web_Studio_Package**: The workspace package located at `apps/web-studio`, published under the name `@kiro-shorts/web-studio`; a React 19 application bundled with Vite.
- **Skeleton_Package**: Either the Core_Parser_Package or the Web_Studio_Package in its foundation state, containing a `package.json`, a `tsconfig.json`, and a minimal entry module.
- **Web_Studio_HTML_Entry**: The Vite `index.html` file at the root of the Web_Studio_Package.
- **Web_Studio_Entry_Module**: The React entry module `apps/web-studio/src/main.tsx` referenced by the Web_Studio_HTML_Entry.
- **Root_Component**: The top-level React component that the Web_Studio_Entry_Module mounts into the page.
- **License_File**: The `LICENSE` file at the Workspace root.
- **Git_Ignore_File**: The `.gitignore` file at the Workspace root.
- **Steering_File**: A Markdown file in `.kiro/steering/` that Kiro loads as agent guidance.
- **Front_Matter**: The YAML block delimited by `---` lines at the top of a Steering_File.
- **Product_Steering**: The Steering_File `.kiro/steering/product.md`.
- **Tech_Steering**: The Steering_File `.kiro/steering/tech.md`.
- **Structure_Steering**: The Steering_File `.kiro/steering/structure.md`.
- **Reel_Rendering_Steering**: The Steering_File `.kiro/steering/reel-rendering.md`.
- **Reels_Directory**: The directory `apps/web-studio/src/reels/` inside the Web_Studio_Package.
- **Typecheck_Command**: The root script `pnpm typecheck`, which runs the TypeScript compiler in no-emit mode across all workspace packages.
- **Build_Command**: The root script `pnpm build`, which builds all workspace packages.
- **Source_File**: Any `.ts` or `.tsx` file under a workspace package's `src/` directory.
- **Public_Repo_URL**: An HTTPS URL of a public GitHub repository that a user pastes into the web studio as an input source.
- **Secret**: A sensitive value appearing in diff or artifact content, including API keys, access tokens, bearer tokens, `.env` file values, passwords embedded in connection strings, and private key material such as PEM-encoded key blocks.
- **Redaction_Mask**: The fixed placeholder string that replaces a Secret before content is rendered.
- **Deterministic_Mode**: The default zero-LLM operating mode in which identical inputs produce identical reel output.
- **Reel_Director_Agent**: The native Kiro custom subagent definition file `.kiro/agents/reel-director.md`.
- **Storyboard_JSON**: The local JSON file, written by the Narrator to the user's machine, that describes reel scenes and narration text.
- **Narrator**: The optional, opt-in feature in which the user invokes the Reel_Director_Agent inside the user's Kiro session to read redacted content and write a Storyboard_JSON file; the Narrator requires zero external LLM API keys.

## Requirements

### Requirement 1: pnpm Workspace Configuration

**User Story:** As a contributor, I want a pnpm workspace that discovers all packages, so that I can install and run scripts across the monorepo with one command.

#### Acceptance Criteria

1. THE Workspace SHALL include a `pnpm-workspace.yaml` file at the repository root that lists the package globs `packages/*` and `apps/*`.
2. WHEN `pnpm install` is run at the Workspace root on a clean checkout, THE Workspace SHALL install dependencies for the Root_Manifest, the Core_Parser_Package, and the Web_Studio_Package and exit with status code 0.
3. WHEN `pnpm install` completes, THE Workspace SHALL link the Core_Parser_Package into the Web_Studio_Package `node_modules` through the `workspace:` protocol.
4. THE Git_Ignore_File SHALL list `node_modules/`, build output directories (`dist/`), TypeScript build info files (`*.tsbuildinfo`), and `.env` files with the `.env.example` file excluded from the ignore rule.

### Requirement 2: Root Package Manifest

**User Story:** As a contributor, I want a root package manifest with shared scripts and pinned tooling, so that every contributor runs the same commands with the same tool versions.

#### Acceptance Criteria

1. THE Root_Manifest SHALL declare the name `kiro-shorts`, the field `"private": true`, and the license identifier `MIT`.
2. THE Root_Manifest SHALL declare a `packageManager` field that pins an exact pnpm version.
3. THE Root_Manifest SHALL declare an `engines.node` field that specifies the minimum supported Node.js major version as 20.
4. THE Root_Manifest SHALL define the scripts `build`, `typecheck`, and `test`, each of which runs the same-named script in every workspace package that defines the script.
5. THE Root_Manifest SHALL declare `typescript` as a root development dependency with an exact pinned version.

### Requirement 3: Shared TypeScript Base Configuration

**User Story:** As a contributor, I want one shared TypeScript configuration, so that every package compiles with the same strictness and module settings.

#### Acceptance Criteria

1. THE Base_TSConfig SHALL enable the `strict` compiler option.
2. THE Base_TSConfig SHALL enable the `noUncheckedIndexedAccess` and `noImplicitOverride` compiler options.
3. THE Base_TSConfig SHALL set the `target` compiler option to `ES2022` or later and the `module` compiler option to an ECMAScript module setting.
4. THE Base_TSConfig SHALL enable the `declaration` and `sourceMap` compiler options.
5. WHEN a Skeleton_Package `tsconfig.json` is evaluated, THE Skeleton_Package `tsconfig.json` SHALL extend the Base_TSConfig through the `extends` field.

### Requirement 4: Core Parser Skeleton Package

**User Story:** As a contributor, I want an empty but buildable core-parser package, so that future diff and `.kiro/` artifact parsing code has a home that is independent of any UI.

#### Acceptance Criteria

1. THE Core_Parser_Package SHALL contain a `package.json` that declares the name `@kiro-shorts/core-parser`, the license identifier `MIT`, the field `"type": "module"`, and the scripts `build`, `typecheck`, and `test`.
2. THE Core_Parser_Package SHALL contain a `src/index.ts` entry module that exports at least one named, typed symbol.
3. THE Core_Parser_Package `package.json` SHALL declare `exports` and `types` fields that resolve to the compiled entry module and its type declarations.
4. THE Core_Parser_Package SHALL declare runtime dependencies only on packages that are free of browser and UI framework dependencies.
5. THE Core_Parser_Package SHALL declare `vitest` and `fast-check` as development dependencies, each with an exact pinned version.
6. WHEN the Core_Parser_Package `test` script is run, THE Core_Parser_Package SHALL execute its test suite with Vitest in single-run (non-watch) mode and exit with status code 0.
7. THE Core_Parser_Package test suite SHALL include at least one property-based test written with fast-check that exercises a symbol exported from `src/index.ts`.

### Requirement 5: Web Studio Skeleton Package

**User Story:** As a contributor, I want a minimal buildable React 19 + Vite web-studio app that already depends on core-parser, so that future reel rendering work starts from a working import path and a mounted React root.

#### Acceptance Criteria

1. THE Web_Studio_Package SHALL contain a `package.json` that declares the name `@kiro-shorts/web-studio`, the field `"private": true`, the license identifier `MIT`, the field `"type": "module"`, and the scripts `dev`, `build`, `typecheck`, and `test`.
2. THE Web_Studio_Package SHALL declare a dependency on `@kiro-shorts/core-parser` using the `workspace:` protocol.
3. THE Web_Studio_Package SHALL declare `react` and `react-dom` as runtime dependencies at React major version 19, each with an exact pinned version.
4. THE Web_Studio_Package SHALL declare `vite`, the Vite React plugin `@vitejs/plugin-react`, `vitest`, `@types/react`, and `@types/react-dom` as development dependencies, each with an exact pinned version.
5. THE Web_Studio_Package SHALL contain the Web_Studio_HTML_Entry with a root DOM element and a module script that references the Web_Studio_Entry_Module.
6. WHEN the Web_Studio_HTML_Entry is loaded in a browser, THE Web_Studio_Entry_Module SHALL mount the Root_Component into the root DOM element using `createRoot` from `react-dom/client`.
7. THE Root_Component SHALL import at least one named symbol from `@kiro-shorts/core-parser`.
8. THE Web_Studio_Package `tsconfig.json` SHALL set the `jsx` compiler option to `react-jsx`.
9. THE Web_Studio_Package SHALL contain the Reels_Directory with a placeholder module, so that the Reel_Rendering_Steering file match pattern targets an existing path.
10. WHEN the Web_Studio_Package `dev` script is run, THE Web_Studio_Package SHALL start the Vite development server.
11. WHEN the Web_Studio_Package `build` script is run, THE Web_Studio_Package SHALL typecheck all Source_Files with the TypeScript compiler in no-emit mode, then produce a production bundle with Vite build in the `dist/` directory, and exit with status code 0.
12. IF the TypeScript compiler reports a type error during the Web_Studio_Package `build` script, THEN THE Web_Studio_Package SHALL skip the Vite build step and exit with a non-zero status code.
13. WHEN the Web_Studio_Package `test` script is run, THE Web_Studio_Package SHALL execute its test suite with Vitest in single-run (non-watch) mode and exit with status code 0.

### Requirement 6: Workspace Build and Typecheck

**User Story:** As a contributor, I want the whole workspace to build and typecheck from the root, so that I can verify the foundation before writing feature code.

#### Acceptance Criteria

1. WHEN the Typecheck_Command is run at the Workspace root after `pnpm install`, THE Workspace SHALL typecheck every workspace package and exit with status code 0.
2. WHEN the Build_Command is run at the Workspace root after `pnpm install`, THE Workspace SHALL build the Core_Parser_Package before the Web_Studio_Package and exit with status code 0.
3. IF a type error exists in any Source_File, THEN THE Typecheck_Command SHALL report the file path and line number of the error and exit with a non-zero status code.
4. WHEN the root `test` script is run at the Workspace root after `pnpm install`, THE Workspace SHALL run every workspace package test suite in single-run mode and exit with status code 0.

### Requirement 7: MIT License

**User Story:** As a maintainer, I want the repository to carry a standard MIT license, so that users and contributors know the terms of use.

#### Acceptance Criteria

1. THE License_File SHALL contain the full, unmodified text of the MIT License as published by the Open Source Initiative.
2. THE License_File SHALL contain a copyright line that states the year 2026 and the copyright holder `kiro-shorts contributors`.
3. THE Root_Manifest, the Core_Parser_Package `package.json`, and the Web_Studio_Package `package.json` SHALL each declare the license identifier `MIT`, matching the License_File.

### Requirement 8: Steering File Front-Matter

**User Story:** As a Kiro user, I want each steering file to declare its inclusion mode using Kiro conventions, so that Kiro loads the right guidance at the right time.

#### Acceptance Criteria

1. THE Product_Steering, the Tech_Steering, and the Structure_Steering SHALL each begin with a Front_Matter block that contains exactly the key `inclusion` with the value `always`.
2. THE Reel_Rendering_Steering SHALL begin with a Front_Matter block that contains the key `inclusion` with the value `fileMatch` and the key `fileMatchPattern` with the value `"apps/web-studio/src/reels/**"`.
3. THE Front_Matter block of every Steering_File SHALL start on line 1 of the file, open and close with a line containing only `---`, and parse as valid YAML.
4. THE Product_Steering, the Tech_Steering, the Structure_Steering, and the Reel_Rendering_Steering SHALL each contain 250 lines or fewer.

### Requirement 9: Product Steering Content

**User Story:** As a Kiro user, I want a product steering file that states the product vision, so that every agent session works toward the same goals.

#### Acceptance Criteria

1. THE Product_Steering SHALL describe kiro-shorts as a local-first web and CLI studio licensed under MIT.
2. THE Product_Steering SHALL list the input sources as local repository git commit diffs, `.kiro/` artifacts (naming specs, steering, hooks, and workflows), and a Public_Repo_URL pasted into the web studio.
3. THE Product_Steering SHALL describe the output as interactive 9:16 vertical code stories.
4. THE Product_Steering SHALL state that Deterministic_Mode is the default mode and that Deterministic_Mode makes zero LLM calls.
5. THE Product_Steering SHALL describe the Narrator as an optional, opt-in feature that operates only on redacted content.
6. THE Product_Steering SHALL state that the Narrator is a native Kiro custom subagent defined by the Reel_Director_Agent file `.kiro/agents/reel-director.md`.
7. THE Product_Steering SHALL state that the Narrator writes its output as a Storyboard_JSON file on the local machine.
8. THE Product_Steering SHALL state that the Narrator requires zero external LLM API keys and runs inside the user's Kiro session.
9. THE Product_Steering SHALL state that kiro-shorts keeps repository content, redacted content, and Storyboard_JSON files on the local machine, and that the only path by which repository content leaves the local machine is the user's own Kiro session when the user explicitly invokes the Narrator on redacted content.
10. THE Product_Steering SHALL state that the web studio fetches a public GitHub repository only after the user explicitly pastes a Public_Repo_URL and starts the fetch.
11. THE Product_Steering SHALL identify the target users and the primary use cases of kiro-shorts.

### Requirement 10: Tech Steering Content

**User Story:** As a Kiro user, I want a tech steering file that records the stack and common commands, so that agents choose consistent libraries and tooling.

#### Acceptance Criteria

1. THE Tech_Steering SHALL list TypeScript in strict mode, pnpm workspaces, and the minimum Node.js major version 20 as the core toolchain.
2. THE Tech_Steering SHALL name `@remotion/player` as the reel playback library and `@shikijs/magic-move` with Shiki as the code token transition library.
3. THE Tech_Steering SHALL name React 19 as the UI framework, Vite as the bundler and development server, Vitest as the test runner, and fast-check as the property-based testing library.
4. THE Tech_Steering SHALL list the root commands for install, build, typecheck, and test, with the test command shown in single-run (non-watch) mode.
5. THE Tech_Steering SHALL list the command that starts the Web_Studio_Package Vite development server.
6. THE Tech_Steering SHALL state that new dependencies are added with exact pinned versions.

### Requirement 11: Structure Steering Content

**User Story:** As a Kiro user, I want a structure steering file that defines layout and modularity rules, so that the codebase stays small, navigable, and consistently organized.

#### Acceptance Criteria

1. THE Structure_Steering SHALL document the Workspace directory layout, including `packages/core-parser`, `apps/web-studio`, the Reels_Directory, and `.kiro/steering/`.
2. THE Structure_Steering SHALL state the responsibility of the Core_Parser_Package as UI-independent parsing of git diffs and `.kiro/` artifacts, including Secret redaction.
3. THE Structure_Steering SHALL state the responsibility of the Web_Studio_Package as the browser studio and reel rendering.
4. THE Structure_Steering SHALL state the dependency direction rule that apps depend on packages and that packages depend on no app.
5. THE Structure_Steering SHALL state the rule that every Source_File contains 250 lines or fewer and that a Source_File approaching the limit is split into focused modules.
6. THE Structure_Steering SHALL state the file naming convention and the test file location convention for Source_Files.

### Requirement 12: Reel Rendering Steering Content

**User Story:** As a Kiro user working in the Reels_Directory, I want rendering guidance loaded automatically, so that reels use Remotion Player and Shiki Magic Move consistently and deterministically.

#### Acceptance Criteria

1. THE Reel_Rendering_Steering SHALL state that reels render at a 9:16 aspect ratio and SHALL specify the default composition width, height, and frames per second.
2. THE Reel_Rendering_Steering SHALL describe how reel compositions are mounted and controlled with `@remotion/player`.
3. THE Reel_Rendering_Steering SHALL describe how code steps are converted into token transitions with `@shikijs/magic-move`, including the use of a fixed Shiki theme and fixed language grammars per reel.
4. THE Reel_Rendering_Steering SHALL state that in Deterministic_Mode identical inputs produce an identical sequence of frames.
5. THE Reel_Rendering_Steering SHALL state that reel code derives all timing and animation values from the frame number and input data, and SHALL list wall-clock time and unseeded randomness as disallowed inputs to reel rendering.

### Requirement 13: Secret Redaction Rules in Reel Rendering Steering

**User Story:** As a user sharing reels of my repository, I want secrets masked before anything is rendered, so that API keys, tokens, `.env` values, and private keys never appear in a reel.

#### Acceptance Criteria

1. THE Reel_Rendering_Steering SHALL state that every Secret is replaced with the Redaction_Mask before content reaches Shiki tokenization, `@remotion/player`, or the Narrator.
2. THE Reel_Rendering_Steering SHALL list the Secret categories covered by redaction: API keys, access and bearer tokens, `.env` file values, passwords in connection strings, and private key material including PEM-encoded key blocks.
3. THE Reel_Rendering_Steering SHALL state that redaction of a `.env` line preserves the variable name and replaces only the value with the Redaction_Mask.
4. THE Reel_Rendering_Steering SHALL state that redaction of a PEM-encoded private key block replaces the entire block, including the header and footer lines, with the Redaction_Mask.
5. THE Reel_Rendering_Steering SHALL state that redaction is deterministic, so that identical input content produces identical redacted output.
6. THE Reel_Rendering_Steering SHALL state that, IF redaction fails for any content segment, THEN that content segment is excluded from the reel rather than rendered unredacted.
7. THE Reel_Rendering_Steering SHALL state that redaction logic resides in the Core_Parser_Package and that reel code consumes only redacted content.
