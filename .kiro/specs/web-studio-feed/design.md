# Design Document: web-studio-feed

## Overview

This design turns `apps/web-studio` into the kiro-shorts studio: a dark, local-first React 19 app that plays a vertical feed of 9:16 reels. Every parsed, redacted, built, and validated value comes from the `@kiro-shorts/core-parser` Public_API. The Studio adds only orchestration (loading, fetching, state), presentation (shell, feed, tabs), and reel rendering (`@remotion/player` compositions with frame-driven Magic Move code transitions).

The design keeps three seams:

1. **Feed loading** (`src/feed/`): small modules that call core-parser functions in a fixed order and return a `CurrentFeed` or a typed `LoadError`. No parsing or redaction logic of its own.
2. **Studio UI** (`src/ui/`, `App.tsx`): a reducer-driven shell with Input_Bar, Filter_Tabs, Feed_View, and Status_Region.
3. **Reels** (`src/reels/`): pure compositions of `(frame, inputProps)`. Code is tokenized once with a fixed Shiki highlighter before playback, and token positions are interpolated from the frame number.

### Research findings

- **Versions (verified with `npm view`)**:
  - `@remotion/player@4.0.547` and `remotion@4.0.547` declare peer `react` and `react-dom` `>=16.8.0` and no `engines` field. React 19.3.1 is accepted.
  - `@shikijs/magic-move@4.6.0` declares `engines.node` `>=20`, an optional peer `react` `^18.2.0 || ^19.0.0`, and an optional peer `shiki` `^4.0.0`.
  - `shiki@4.6.0` declares `engines.node` `>=20`.
  - All four packages accept Node 20.19.0 and React 19.3.1.
- **Magic Move core API**: `@shikijs/magic-move/core` exports `codeToKeyedTokens(highlighter, code, { lang, theme }, lineNumbers?)` and `syncTokenKeys(from, to, options?)`. It also exports the `KeyedToken` and `KeyedTokensInfo` types. The framework renderers (`/react`, `/renderer`) animate with their own CSS durations and timers, which the reel-rendering steering forbids. The Studio therefore uses only the core keying and diffing API and positions tokens itself from the frame number.
- **Shiki 4 modules**:
  - `shiki/core` exports `createHighlighterCore`.
  - `shiki/engine/javascript` exports `createJavaScriptRegexEngine`, which needs no WASM.
  - Every language id that the core-parser language table produces resolves as `shiki/langs/<id>.mjs`. This was checked for all 26 ids.
  - The theme resolves as `shiki/themes/github-dark.mjs`.
  - Shiki supports `text` natively, with no grammar to load.
- **Remotion Player behavior** ([Player docs](https://www.remotion.dev/docs/player/player), [Telemetry docs](https://www.remotion.dev/docs/telemetry)):
  - Telemetry applies only to rendering APIs (`renderMedia`, `renderMediaOnWeb`, and similar). The `<Player>` sends none.
  - By default the Player stores the volume preference in `localStorage`. Passing `initialVolume` turns off both the read and the write.
  - `errorFallback` renders a fallback when the composition throws. `noSuspense` helps in tests.
  - Remotion is source-available under the Remotion License. It is free for individuals and small companies, and larger companies need a paid company license. It is not MIT. kiro-shorts packages stay MIT. The dependency license is noted here for the maintainers.
  - Content was rephrased for compliance with licensing restrictions.
- **Core-parser export surface**: the root `index.ts` does not re-export `COMPOSITION_DEFAULTS`, `REEL_KINDS`, `SCENE_KINDS`, `LANGUAGE_TABLE`, or `DEFAULT_LANGUAGE`. Changing the core-parser Public_API is out of scope, so the Studio defines its own `REEL_WIDTH/HEIGHT/FPS`, Reel_Kind order, and Grammar_Set constants. Tests check them against values observed in core-parser outputs (see Testing Strategy).

### Design decisions

- **DD1: Frame-driven Magic Move.** The Studio keys tokens with `codeToKeyedTokens` and `syncTokenKeys`, lays them out on a monospace `ch`/`em` grid, and interpolates position and opacity from `transitionProgress(frame, duration)`. It never uses the Magic Move renderer's timers (Requirement 8.1, 8.2, reel-rendering steering).
- **DD2: Tab-aware layout.** Each keyed token is split at tab characters. A tab segment is an absolutely positioned span that holds the literal `\t`, with a width that reaches the next 4-column tab stop. Line text stays verbatim in the DOM (Requirement 8.8).
- **DD3: JavaScript regex engine** for Shiki. It avoids loading WASM and works the same in jsdom.
- **DD4: Lazy grammar chunks.** The Highlighter is created once at Studio start with dynamic `import()` of the bundled `shiki/langs/*.mjs` and `shiki/themes/github-dark.mjs` modules. Vite emits these as same-origin chunks of the Studio itself. They are app assets, not Studio data requests, and no `fetch` call goes anywhere except the Repo_Fetcher. This is an interpretation of Requirement 11.4; Open Questions explains how to switch to static imports.
- **DD5: Scene views take `frame` as a prop.** `ReelComposition` reads `useCurrentFrame()` inside each `Sequence` and passes the local frame down. Scene views are then plain React components that tests can render without a Remotion context.
- **DD6: One reducer** (`studio-reducer.ts`) owns Current_Feed, Kind_Filter, Active_Reel index, load status, and messages. The reducer is pure and tested directly.
- **DD7: Load generations.** Every load gets an incrementing id and an `AbortController`. Starting a load aborts the previous one, and a result is dispatched only when its id is still current (Requirement 9.9, 9.10).
- **DD8: Rate-limit short-circuit.** After any request returns a rate-limit response (403 or 429 with `X-RateLimit-Remaining: 0`), the Repo_Fetcher issues no further single-commit or contents requests. It counts the remaining items as skipped. This follows Requirement 9.11's "skip and continue" without spending requests that are certain to fail.
- **DD9: Tree failure is non-fatal.** If the tree request fails with anything other than a rate limit, the feed is built with an empty File_Map, and the failure counts as one skipped item.
- **DD10: Player hardening.**
  - `initialVolume={0}` and `showVolumeControls={false}` keep the Player away from `localStorage` (Requirement 11.7).
  - `spaceKeyToPlayOrPause={false}` gives the Feed_View sole ownership of Space and K (Requirement 6.6).
  - `acknowledgeRemotionLicense` is not set. Acknowledging the license is the maintainers' decision.

## Architecture

```mermaid
flowchart TB
  subgraph Studio["apps/web-studio"]
    App["App.tsx (Studio_Shell)"]
    Reducer["ui/studio-reducer.ts"]
    Loader["feed/use-feed-loader.ts"]
    subgraph Feed["src/feed (Feed_Loader + sources)"]
      Demo["load-demo.ts + demo/ fixtures"]
      GitLog["load-git-log.ts"]
      Story["load-storyboard.ts"]
      GH["load-github.ts"]
      Fetcher["repo-fetcher.ts"]
      Client["github-client.ts (only fetch caller)"]
      File["file-loader.ts"]
    end
    subgraph UI["src/ui"]
      Input["InputBar.tsx"]
      Tabs["FilterTabs.tsx"]
      View["FeedView.tsx"]
      Card["ReelCard.tsx"]
      Player["ReelPlayer.tsx"]
      Status["StatusRegion.tsx"]
    end
    subgraph Reels["src/reels"]
      Comp["ReelComposition.tsx"]
      Scenes["Scene views"]
      Code["CodeTransition.tsx"]
      HL["highlighter.ts"]
      Prep["prepare-code.ts"]
    end
  end
  CP["@kiro-shorts/core-parser (Public_API)"]
  GHAPI["https://api.github.com"]

  App --> Reducer
  App --> Loader
  Loader --> Demo & GitLog & Story & GH
  GH --> Fetcher --> Client --> GHAPI
  Loader --> File
  Demo & GitLog & Story & GH --> CP
  Input --> Loader
  App --> Tabs & View & Status
  View --> Card --> Player --> Comp --> Scenes & Code
  Card --> Prep --> HL
```

Data flow rules:

- Only `feed/*` modules call core-parser functions that parse, redact, build, or validate. UI and reel code receive a `ReelFeedManifest` that comes from `buildReelFeed` or from `parseReelFeedJson` with `ok: true` (Requirement 11.1).
- Only `feed/github-client.ts` calls `fetch` (Requirement 11.4).
- Reel code imports only types from core-parser (`Reel`, `Scene`, `CodeStep`). It never imports parsing functions.

### GitHub fetch sequence

```mermaid
sequenceDiagram
  participant U as User
  participant IB as InputBar
  participant L as useFeedLoader
  participant CP as core-parser
  participant RF as repo-fetcher
  participant API as api.github.com
  U->>IB: paste URL, Fetch / Enter
  IB->>L: fetchRepo(rawUrl)
  L->>CP: parsePublicRepoUrl(trim(rawUrl))
  alt invalid
    L-->>IB: inline error (zero requests)
  else valid
    L->>L: abort previous load, new generation
    L->>RF: fetchRepoPayloads(target, signal, onProgress)
    RF->>API: GET commitsPath(owner, repo, ref)&per_page=10
    loop up to 10 commits
      RF->>API: GET commitPath(owner, repo, sha)
    end
    RF->>API: GET treePath(owner, repo, newestSha)
    RF->>CP: mapTreePayload(tree)
    loop up to 25 Kiro_File paths
      RF->>API: GET contentsPath(owner, repo, path, newestSha)
    end
    RF-->>L: raw payloads + skipped count
    L->>CP: mapCommitPayload / mapContentsPayload
    L->>CP: redactCommits, redactKiroFiles, parseRedactedArtifacts
    L->>CP: buildReelFeed(commits, artifacts, "github:owner/repo")
    L-->>U: Current_Feed (if generation still current)
  end
```

## Components and Interfaces

### Dependencies (Requirement 1.1, 1.2)

| Package | Version | Kind | Notes |
| --- | --- | --- | --- |
| `@remotion/player` | `4.0.547` | dependency | peer react/react-dom `>=16.8.0`; no `engines` |
| `remotion` | `4.0.547` | dependency | same version as the Player (D7) |
| `@shikijs/magic-move` | `4.6.0` | dependency | `engines.node >=20`; peer `shiki ^4.0.0` |
| `shiki` | `4.6.0` | dependency | `engines.node >=20` |

- Install command: `pnpm --filter @kiro-shorts/web-studio add --save-exact @remotion/player@4.0.547 remotion@4.0.547 @shikijs/magic-move@4.6.0 shiki@4.6.0`.
- No new devDependencies, and no `fast-check` (D8).
- If `pnpm install` reports "Ignored build scripts", the package goes into the root `pnpm.onlyBuiltDependencies` array, per tech.md.

### File layout

Every file is planned to stay under 250 lines. Line estimates are in parentheses.

```text
apps/web-studio/
├── package.json                    # + 4 exact-pinned deps
├── vite.config.ts                  # + test.setupFiles: ["src/test-setup.ts"]
└── src/
    ├── main.tsx                    # unchanged: createRoot(#root).render(<App />)
    ├── App.tsx                     # Studio_Shell layout (~120)
    ├── App.test.tsx                # shell smoke + zero-fetch-on-load test
    ├── vite-env.d.ts               # /// <reference types="vite/client" />
    ├── test-setup.ts               # jsdom stubs: matchMedia, scrollIntoView, ResizeObserver
    ├── boundaries.test.ts          # static checks over src via import.meta.glob
    ├── theme/
    │   ├── tokens.ts               # THEME palette + spacing (single source) (~60)
    │   ├── tokens.test.ts          # WCAG contrast of token pairs
    │   ├── ThemeStyle.tsx          # emits :root { --ks-* } from THEME (~40)
    │   └── studio.css              # layout + component styles using var(--ks-*)
    ├── feed/
    │   ├── types.ts                # CurrentFeed, FeedSource, LoadError, LoadResult (~70)
    │   ├── kind-labels.ts          # KIND_ORDER, KIND_LABELS, kindCounts (~40)
    │   ├── pipeline.ts             # redact + build helper shared by sources (~60)
    │   ├── load-demo.ts            # buildDemoFeed() (~30)
    │   ├── load-git-log.ts         # loadGitLogText(name, text) (~50)
    │   ├── load-storyboard.ts      # loadStoryboardText(name, text) (~30)
    │   ├── load-github.ts          # buildGithubFeed(target, payloads) (~70)
    │   ├── github-client.ts        # getJson(): the only fetch caller (~80)
    │   ├── repo-fetcher.ts         # fetchRepoPayloads() with budget + progress (~140)
    │   ├── repo-target.ts          # toRepoTarget(parse result) incl. D3 ref rule (~30)
    │   ├── file-loader.ts          # readLocalFile(file) + MAX_FILE_SIZE (~40)
    │   ├── messages.ts             # fixed user-facing strings + formatLoadError (~90)
    │   ├── use-feed-loader.ts      # React hook: generations, abort, dispatch (~150)
    │   ├── demo/
    │   │   ├── demo-git-log.ts     # DEMO_GIT_LOG: fictional `git log -p` text (≤250)
    │   │   └── demo-kiro-files.ts  # DEMO_KIRO_FILES: fictional File_Map (≤250)
    │   └── *.test.ts               # co-located unit tests
    ├── ui/
    │   ├── studio-reducer.ts       # StudioState, actions, reducer, nav helpers (~160)
    │   ├── StudioHeader.tsx        # title, source label, count, badges, exclusion summary
    │   ├── InputBar.tsx            # URL field, Fetch, Cancel, file picker, Load Demo
    │   ├── FilterTabs.tsx          # WAI-ARIA tabs, manual activation
    │   ├── FeedView.tsx            # tabpanel + focusable region, keys, scroll, nav
    │   ├── feed-keys.ts            # key → intent mapping + target guards (~60)
    │   ├── ReelCard.tsx            # poster | preparing | player | error
    │   ├── ReelPoster.tsx
    │   ├── ReelPlayer.tsx          # <Player> mount, autoplay, PlayerRef toggle
    │   ├── ReelErrorBoundary.tsx   # class error boundary
    │   ├── StatusRegion.tsx        # role=status polite + role=alert errors
    │   ├── ShortcutHint.tsx
    │   ├── use-reduced-motion.ts   # matchMedia hook with safe fallback
    │   └── *.test.tsx
    └── reels/
        ├── placeholder.ts          # kept (Requirement 1.6)
        ├── constants.ts            # REEL_WIDTH, REEL_HEIGHT, REEL_FPS, layout sizes
        ├── ReelComposition.tsx     # Sequence per scene, passes local frame
        ├── scene-timing.ts         # sceneSlots(scenes)
        ├── SceneView.tsx           # dispatch on scene.kind
        ├── TextScene.tsx           # problem | result
        ├── RequirementScene.tsx
        ├── TaskProgressScene.tsx
        ├── SteeringScene.tsx
        ├── AgentScene.tsx
        ├── HookScene.tsx
        ├── Caption.tsx             # narration caption
        ├── CodeTransition.tsx      # tokenized transition renderer
        ├── PlainCode.tsx           # highlighter-failed fallback
        ├── code-layout.ts          # layoutTokens(): tab-aware grid positions
        ├── code-frame.ts           # transitionProgress(), tokenFrameStates()
        ├── code-font.ts            # codeFontSize()
        ├── highlighter.ts          # REEL_THEME, GRAMMAR_SET, getReelHighlighter()
        ├── use-highlighter.ts      # { status, highlighter }
        ├── prepare-code.ts         # prepareReelCode(reel, highlighter)
        └── *.test.ts(x)
```

### Feed loading (`src/feed/`)

```ts
// feed/types.ts
import type { ExclusionRecord, ReelFeedManifest, RepoUrlErrorCode, ValidationError }
  from "@kiro-shorts/core-parser";

export type FeedSource = "demo" | "github" | "git-log-file" | "storyboard-file";

export interface CurrentFeed {
  manifest: ReelFeedManifest;   // from buildReelFeed or parseReelFeedJson ok:true only
  source: FeedSource;
  exclusions: ExclusionRecord[]; // counted, never displayed verbatim
  issueCount: number;            // Parse_Issues (git log) or mapping issues (github)
  skippedCount: number;          // skipped commits / Kiro_Files (github)
}

export type LoadError =
  | { kind: "invalid-url"; code: RepoUrlErrorCode }
  | { kind: "repo-not-found" }            // 404 on commit list
  | { kind: "rate-limited" }              // 403/429 + X-RateLimit-Remaining: 0
  | { kind: "network" }                   // commit list without HTTP response
  | { kind: "http"; status: number }      // other non-2xx on commit list
  | { kind: "file-too-large" }
  | { kind: "file-read-failed" }
  | { kind: "no-commits" }
  | { kind: "invalid-storyboard"; errors: ValidationError[] };

export type LoadResult = { ok: true; feed: CurrentFeed } | { ok: false; error: LoadError };
```

`pipeline.ts` holds the one shared sequence, so each source module stays a few lines long:

```ts
// feed/pipeline.ts
import { buildReelFeed, parseRedactedArtifacts, redactCommits, redactKiroFiles }
  from "@kiro-shorts/core-parser";
import type { ExclusionRecord, FileMap, ParsedCommit, ReelFeedManifest }
  from "@kiro-shorts/core-parser";

export interface PipelineOutput { manifest: ReelFeedManifest; exclusions: ExclusionRecord[] }

/** parsed commits + raw File_Map → redact → parse artifacts → build feed. */
export function runFeedPipeline(
  commits: ParsedCommit[], files: FileMap, sourceDescription: string,
): PipelineOutput {
  const redactedCommits = redactCommits(commits);
  const redactedFiles = redactKiroFiles(files);
  const artifacts = parseRedactedArtifacts(redactedFiles.files);
  return {
    manifest: buildReelFeed(redactedCommits.commits, artifacts, sourceDescription),
    exclusions: [...redactedCommits.exclusions, ...redactedFiles.exclusions],
  };
}
```

| Module | Signature | Core-parser calls (in order) |
| --- | --- | --- |
| `load-demo.ts` | `buildDemoFeed(): CurrentFeed` | `parseGitLog(DEMO_GIT_LOG)` → `runFeedPipeline(commits, DEMO_KIRO_FILES, "demo")` (Requirement 3.2) |
| `load-git-log.ts` | `loadGitLogText(fileName: string, text: string): LoadResult` | `parseGitLog`; zero commits → `no-commits`; else `runFeedPipeline(commits, [], "git-log:" + fileName)` (Requirement 10.7–10.9) |
| `load-storyboard.ts` | `loadStoryboardText(text: string): LoadResult` | `parseReelFeedJson`; `ok:false` → `invalid-storyboard` (Requirement 10.4–10.6) |
| `load-github.ts` | `buildGithubFeed(target: RepoTarget, payloads: RepoPayloads): CurrentFeed` | `mapCommitPayload` per commit, `mapContentsPayload` per file, then `runFeedPipeline(..., "github:owner/repo")` (Requirement 9.7, 9.11). `mapTreePayload` runs inside the fetcher, because it chooses which paths to request. |
| `repo-target.ts` | `toRepoTarget(input: string): { ok: true; target: RepoTarget } \| { ok: false; code: RepoUrlErrorCode }` | `parsePublicRepoUrl(input.trim())`. The ref is `extraPath.slice("/tree/".length)` when `extraPath` starts with `/tree/` and the rest is non-empty, otherwise `undefined` (D3). |
| `file-loader.ts` | `readLocalFile(file: File): Promise<{ ok: true; text: string } \| { ok: false; error: "file-too-large" \| "file-read-failed" }>` | none. It checks `file.size > MAX_FILE_SIZE` (5,242,880) before reading, then calls `file.text()`, which decodes UTF-8 (Requirement 10.2, 10.3). |
| `kind-labels.ts` | `KIND_ORDER: readonly ReelKind[]`, `KIND_LABELS: Record<ReelKind, string>`, `kindCounts(reels)` | none |

`isStoryboardFileName(name)` is `name.toLowerCase().endsWith(".json")` (D4). It lives in `file-loader.ts`.

### GitHub client and Repo_Fetcher

```ts
// feed/github-client.ts — the only module that calls fetch
export const GITHUB_API_ORIGIN = "https://api.github.com";

export type GetJsonResult =
  | { kind: "ok"; body: unknown }
  | { kind: "http"; status: number; rateLimited: boolean }
  | { kind: "network" }
  | { kind: "aborted" };

export async function getJson(
  path: string, signal: AbortSignal, fetchImpl: typeof fetch = fetch,
): Promise<GetJsonResult>;
// fetchImpl(GITHUB_API_ORIGIN + path, {
//   method: "GET", credentials: "omit", signal, referrerPolicy: "no-referrer",
//   headers: { Accept: "application/vnd.github+json" },   // no Authorization
// })
// rateLimited = (status === 403 || status === 429)
//               && response.headers.get("X-RateLimit-Remaining") === "0"
// A JSON body parse failure maps to { kind: "http", status, rateLimited: false }.
```

The client asserts that `path` starts with `/repos/`. A caller therefore cannot build a URL with another origin.

```ts
// feed/repo-fetcher.ts
export const MAX_FETCH_COMMITS = 10;     // Fetch_Budget (D2)
export const MAX_FETCH_KIRO_FILES = 25;

export interface RepoTarget { owner: string; repo: string; ref?: string }
export interface RepoPayloads {
  commits: unknown[];       // single-commit bodies that returned 2xx, newest first
  contents: unknown[];      // contents bodies that returned 2xx
  skippedCount: number;     // failed or short-circuited requests (DD8, DD9)
  issueCount: number;       // mapTreePayload issues (e.g. tree-truncated)
}
export type FetchProgress =
  | { phase: "commit"; n: number; total: number }
  | { phase: "kiro-file"; n: number; total: number };
export type FetchOutcome =
  | { ok: true; payloads: RepoPayloads }
  | { ok: false; error: Extract<LoadError, { kind: "repo-not-found" | "rate-limited" | "network" | "http" }> }
  | { ok: false; aborted: true };

export async function fetchRepoPayloads(
  target: RepoTarget,
  options: { signal: AbortSignal; onProgress: (p: FetchProgress) => void; fetchImpl?: typeof fetch },
): Promise<FetchOutcome>;
```

The algorithm issues requests one at a time, so the progress numbers stay exact:

1. List: `getJson(commitsPath(owner, repo, ref) + sep + "per_page=10")`, where `sep` is `&` if the path already contains `?`, else `?`.
   - Outcomes map in this order: `rate-limited` (Requirement 9.13), 404 → `repo-not-found` (Requirement 9.12), `network` → `network` (Requirement 9.14), other non-2xx → `http` (Requirement 9.15).
   - A body that is not an array is treated as an empty list.
2. Shas: the first `MAX_FETCH_COMMITS` entries whose `sha` is a string.
3. Commits: for each sha, `onProgress({ phase: "commit", n, total })`, then `getJson(commitPath(...))`. A non-ok result adds one to `skippedCount` (Requirement 9.11).
4. Tree: if at least one sha exists, `getJson(treePath(owner, repo, shas[0]))`.
   - A rate limit maps to `rate-limited` and the fetch fails (Requirement 9.13).
   - Any other failure adds one to `skippedCount` and leaves zero paths (DD9).
   - On ok, `mapTreePayload(body)`. Its `paths.slice(0, MAX_FETCH_KIRO_FILES)` are the file paths, and its issues are counted.
5. Contents: for each path, report progress `kiro-file`, then `getJson(contentsPath(owner, repo, path, shas[0]))`. A failure adds one to `skippedCount`.
6. At any point, `signal.aborted` or a `kind: "aborted"` result returns `{ ok: false, aborted: true }`.
7. After the first rate-limited commit or contents response, the remaining items are counted as skipped and are not requested (DD8).

The worst case is 1 + 10 + 1 + 25 = 37 requests.

### Feed loader hook

```ts
// feed/use-feed-loader.ts
export interface FeedLoader {
  loadDemo(): void;                     // synchronous build, still bumps generation
  fetchRepo(rawUrl: string): void;      // validates first; invalid → urlError, zero requests
  loadFile(file: File): void;
  cancel(): void;                       // aborts current load, keeps Current_Feed
}
export function useFeedLoader(dispatch: Dispatch<StudioAction>, fetchImpl?: typeof fetch): FeedLoader;
```

- The hook keeps `generationRef` (a number) and `controllerRef` (an `AbortController | null`).
- Each load first calls `controllerRef.current?.abort()`, then increments the generation and dispatches `load-started`.
- Results dispatch only if `generation === generationRef.current` (DD7).
- `cancel()` aborts, increments the generation, and dispatches `load-cancelled`. The previous Current_Feed stays (Requirement 9.9).
- `App` builds the initial state with `buildDemoFeed()` in the `useReducer` initializer, so start-up issues zero network requests (Requirement 3.1, 9.6).

### Studio state (`ui/studio-reducer.ts`)

```ts
export type KindFilter = "all" | ReelKind;
export type LoadStatus = "idle" | "loading";

export interface StudioState {
  feed: CurrentFeed;
  kindFilter: KindFilter;
  activeIndex: number;          // index into visibleReels(state)
  loadStatus: LoadStatus;
  statusMessage: string;        // polite live text (progress, active reel, notices)
  alertLines: string[];         // role=alert lines; [] when none
  urlError?: RepoUrlErrorCode;  // shown next to the URL field
}

export type StudioAction =
  | { type: "load-started" }
  | { type: "load-progress"; progress: FetchProgress }
  | { type: "feed-loaded"; feed: CurrentFeed; notice?: string }
  | { type: "load-failed"; error: LoadError }
  | { type: "load-cancelled" }
  | { type: "url-invalid"; code: RepoUrlErrorCode }
  | { type: "filter-changed"; filter: KindFilter }
  | { type: "active-changed"; index: number };

export function studioReducer(state: StudioState, action: StudioAction): StudioState;
export function visibleReels(feed: CurrentFeed, filter: KindFilter): Reel[];
export function stepIndex(index: number, count: number, delta: -1 | 1): number; // clamps, no wrap (D5)
export function activeAnnouncement(position: number, count: number, title: string): string;
// → `Reel ${position} of ${count}: ${title}`
```

Reducer rules:

- **`feed-loaded`** sets `feed`. It also sets `kindFilter: "all"` (Requirement 5.7) and `activeIndex: 0` (Requirement 4.2), clears alerts, and sets `loadStatus: "idle"`. The status message is built from the counts:
  - the skipped count (Requirement 9.11);
  - the parse issue count (Requirement 10.9);
  - `No reels could be built from this repository` for an empty github feed (Requirement 9.16);
  - the active reel announcement.
- **`load-failed`** keeps `feed` (Requirement 9.12–9.15, 10.3, 10.6, 10.8) and sets `alertLines` from `formatLoadError`.
- **`filter-changed`** resets `activeIndex` to 0 (Requirement 4.2).
- **`active-changed`** clamps the index and sets the announcement (Requirement 4.9).

### Messages (`feed/messages.ts`)

All strings are fixed. The only interpolations are counts, HTTP status numbers, error codes, JSON Pointer paths, Kind_Labels, and reel titles from a validated manifest. No message includes a `ParseIssue.message`, a `ValidationError.message`, an `ExclusionRecord.path` or `reason`, or the raw URL (Requirement 11.3).

| Key | Text |
| --- | --- |
| `invalid-url: too-long` | `The URL is too long.` |
| `invalid-url: unsupported-scheme` | `Use an https:// GitHub URL.` |
| `invalid-url: credentials-not-allowed` | `Remove the username or password from the URL.` |
| `invalid-url: unsupported-host` | `Only github.com repository URLs are supported.` |
| `invalid-url: invalid-repo-path` | `Use a URL like https://github.com/owner/repo.` |
| `repo-not-found` | `Repository not found or not public` |
| `rate-limited` | `GitHub rate limit reached, try again later` |
| `network` | `Network error, check your connection` |
| `http` | `GitHub request failed (HTTP <status>)` |
| `file-too-large` | `File is larger than 5 MB` |
| `file-read-failed` | `The file could not be read.` |
| `no-commits` | `No commits found. Create the file with git log -p.` |
| `invalid-storyboard` | the first 5 errors as `<code> at <path>` (path `""` shown as `(root)`), then `…and <n> more errors` when `n > 0` |
| progress | `Fetching commit <n> of <total>`, `Fetching .kiro file <n> of <total>` |
| exclusion summary | `<count> segments hidden because they could not be safely redacted` |
| empty filter | `No <Kind_Label> reels in this feed` |
| render error | `This reel could not be rendered` |
| preparing | `Preparing code…` |

### UI components (`src/ui/`, `App.tsx`)

**App (Studio_Shell)** (Requirement 2.1, 2.6, 12.2). The DOM order is header, InputBar, ShortcutHint, FilterTabs, FeedView, then StatusRegion. This is also the Tab order. App also renders `<ThemeStyle />`, calls `useHighlighter()` once at mount (DD4), and passes the highlighter state to the FeedView.

**StudioHeader** shows:

- the `<h1>kiro-shorts studio</h1>` heading;
- the Feed_Source label (`Demo`, `GitHub`, `git log file`, `Storyboard file`), followed by `manifest.source`;
- `<n> reels`;
- a `Narrated` badge when `manifest.mode === "narrated"` (Requirement 10.10);
- the Exclusion_Summary when `exclusions.length > 0` (Requirement 11.2).

**InputBar** (Requirement 9.1–9.3, 9.8, 10.1, 3.8):

- a `<form>` with a labelled `<input type="url" id="repo-url">`;
- the inline error `<p id="repo-url-error">`, linked through `aria-describedby` only when present, with `aria-invalid` set;
- `Fetch` (submit, disabled while loading), `Cancel` (enabled only while loading), and a `<label>`-wrapped `<input type="file" accept=".txt,.log,.patch,.diff,.json">` labelled `Load git log or storyboard file`;
- `Load Demo`.

Submitting the form covers both a button click and Enter (Requirement 9.2). After each selection the file input value resets, so selecting the same file again re-triggers the load.

**FilterTabs** (Requirement 5.1–5.6):

- `role="tablist" aria-label="Reel kinds"`. Tabs are `<button role="tab" id="tab-<key>" aria-selected aria-controls="feed-panel">`, with label `<Kind_Label> <count>`.
- Roving `tabIndex`: the selected tab gets 0 and the others get -1.
- ArrowRight and ArrowLeft move focus with wraparound. Home and End jump to the first and last tab.
- Activation is manual: click, Enter, or Space calls `onSelect`.

**FeedView** (Requirement 4, 5.3, 5.8, 6.1, 6.6, 12.3, 12.6):

```tsx
<div role="tabpanel" id="feed-panel" aria-labelledby={`tab-${filter}`}>
  <section className="feed" aria-label="Reel feed" tabIndex={0}
           onKeyDown={onKey} onScroll={onScroll} ref={scrollerRef}>
    {reels.map((reel, i) => <ReelCard key={reel.id} active={i === activeIndex} … />)}
  </section>
  <nav aria-label="Reel navigation">
    <button disabled={activeIndex === 0}>Previous</button>
    <span>{position} / {count}</span>
    <button disabled={activeIndex === count - 1}>Next</button>
  </nav>
</div>
```

- The tabpanel wrapper takes the tab's label (Requirement 5.3). The inner focusable `section` carries the accessible name `Reel feed` (Requirement 12.3). Together they form the Feed_View.
- `feed-keys.ts` maps keys to intents:
  - ArrowDown or PageDown → `next`; ArrowUp or PageUp → `previous`;
  - Space or `k`/`K` → `toggle`.
- Guards:
  - All intents are ignored when the event target is a text field (`input` of a text type, `textarea`, or `[contenteditable]`) (Requirement 4.11).
  - `toggle` is also ignored when the target is a `button` or sits inside the Player element (Requirement 6.6).
- Handled keys call `preventDefault()`.
- When `activeIndex` changes, an effect calls `cards[activeIndex].scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" })` (Requirement 4.2–4.4, 12.6).
- Scroll snapping uses CSS `scroll-snap-type: y mandatory`.
- `onScroll` is debounced by 120 ms. It then computes `snappedIndex(scrollTop, cardStride, count)`, where the stride is the first card's `offsetHeight` plus the gap. If the result differs from `activeIndex`, it dispatches `active-changed` (Requirement 4.8). A programmatic scroll ends on the active card, so it causes no extra dispatch. The debounce is a UI timer outside reel code, which the determinism rules allow.
- Zero visible reels render the empty-filter message and no cards (Requirement 5.8).

**ReelCard** (Requirement 6.1, 6.8, 8.6, 12.3):

- `<article aria-label="<Kind_Label>: <title>" aria-current={active || undefined}>`, styled with `aspect-ratio: 9 / 16; height: 100%; max-width: 100%`, so it scales to the available height without cropping (Requirement 2.5).
- It renders one of these states:
  - `ReelPoster` when not active;
  - `Preparing code…` when active and the highlighter status is `loading`;
  - otherwise `<ReelErrorBoundary fallback=…><ReelPlayer …/></ReelErrorBoundary>`.

`prepareReelCode` runs in a `useMemo` keyed on `reel.id` and the highlighter. Tokenizing completes before the Player mounts (Requirement 8.4).

**ReelPoster** shows the title, the Kind_Label, and the duration as `<seconds>s`, where seconds = `Math.round(durationInFrames / REEL_FPS)`.

**ReelPlayer** (Requirement 6.2–6.5, 6.7, DD10):

```tsx
<Player
  ref={playerRef}
  component={ReelComposition}
  inputProps={{ reel, code }}          // memoized
  compositionWidth={REEL_WIDTH} compositionHeight={REEL_HEIGHT} fps={REEL_FPS}
  durationInFrames={reel.durationInFrames}
  controls initialFrame={0} autoPlay={!reducedMotion}
  initialVolume={0} showVolumeControls={false}
  spaceKeyToPlayOrPause={false} clickToPlay
  errorFallback={() => <p role="alert">This reel could not be rendered</p>}
  style={{ width: "100%", height: "100%" }}
/>
```

- The card is keyed by `reel.id`, so a change of Active_Reel unmounts the old Player (Requirement 6.7).
- A `useImperativeHandle` exposes `toggle()`, which calls `playerRef.current?.toggle()`. The FeedView calls it for the `toggle` intent.
- A mount effect calls `seekTo(0)`, and then `play()` unless reduced motion is requested. This guards against autoplay being ignored.

**StatusRegion** (Requirement 12.4) renders a `<div role="status" aria-live="polite">` with `statusMessage`. When `alertLines` is non-empty, it also renders a `<div role="alert">` with one line per entry.

**ShortcutHint** (Requirement 12.5) is the static text `↑/↓ or PageUp/PageDown: previous/next reel · Space or K: play/pause · ←/→, Home/End: move between tabs`.

**use-reduced-motion.ts** returns `window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false` and subscribes to changes.

### Theme (`src/theme/`) (Requirement 2.2–2.4)

`tokens.ts` is the single palette. `ThemeStyle.tsx` turns it into CSS custom properties. Reel compositions import the same object for inline styles.

```ts
export const THEME = {
  bg: "#0d1117", surface: "#161b22", surfaceRaised: "#1f2630", border: "#30363d",
  text: "#e6edf3", textMuted: "#9da7b3", accent: "#a78bfa", focus: "#58a6ff",
  danger: "#ff7b72", codeBg: "#0b0f14",
  fontUi: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  fontMono: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
} as const;
```

- Fonts are system stacks only, with no remote fonts (Requirement 11.5).
- `studio.css` defines `:focus-visible { outline: 3px solid var(--ks-focus); outline-offset: 2px }` for all controls (Requirement 2.4).
- `tokens.test.ts` asserts that text and muted text reach at least 4.5:1 against `bg`, `surface`, and `surfaceRaised`, and that `focus` reaches at least 3:1 against `bg` and `surface` (Requirement 2.3). If a pair falls short, a token value changes. The ratio checks stay.

### Reel compositions (`src/reels/`)

```ts
// reels/constants.ts
export const REEL_WIDTH = 1080;
export const REEL_HEIGHT = 1920;
export const REEL_FPS = 30;
export const REEL_PADDING = 48;           // composition px
export const MIN_CODE_FONT_SIZE = 18;     // Requirement 7.12
export const MAX_CODE_FONT_SIZE = 40;
export const CODE_LINE_HEIGHT = 1.5;      // em
export const TAB_WIDTH = 4;               // columns
```

```ts
// reels/scene-timing.ts
export interface SceneSlot { from: number; durationInFrames: number }
export function sceneSlots(scenes: readonly Scene[]): SceneSlot[]; // running sum (Requirement 7.1)
```

`ReelComposition({ reel, code }: ReelInputProps)` renders an `AbsoluteFill` with the `THEME.bg` background. For each scene `i` it renders a `<Sequence from={slot.from} durationInFrames={slot.durationInFrames}>` containing a `<SceneSlot>`. `SceneSlot` reads `useCurrentFrame()` (the local frame) and renders `<SceneView scene frame code={code[i]} />`.

```ts
export interface ReelInputProps { reel: Reel; code: PreparedCode }
export type PreparedCode = ReadonlyArray<PreparedCodeScene | undefined>; // by scene index
export interface SceneViewProps { scene: Scene; frame: number; code?: PreparedCodeScene }
```

Scene views (Requirement 7.4–7.11) render only the fields that are present (Requirement 7.11):

- **TextScene** (`problem`, `result`): `<h2>` title and `<p>` text.
- **RequirementScene**: `<h2>` title and `<ul>` with `<li>` per criterion.
- **TaskProgressScene**:
  - text `<c> / <t> tasks`;
  - `<div role="progressbar" aria-valuenow={c} aria-valuemin={0} aria-valuemax={t}>` with fill width `c / t`.
  - When `t === 0`, the fill width is 0.
- **SteeringScene**: title, summary, `inclusion` mode label, and `fileMatchPattern` in `<code>` when present.
- **AgentScene**: title and summary.
- **HookScene**: title, trigger, matcher when present, actionType, and `command` (in `<pre>`) or `prompt` (in `<p>`).
- **Caption**: rendered by `SceneView` for any scene with `narration`, as a bottom-anchored caption.

Text styles use `white-space: pre-wrap; overflow-wrap: anywhere` (Requirement 7.12). A short fade-in uses `interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" })`. That value depends only on the frame (Requirement 7.2).

### Code transitions

```ts
// reels/highlighter.ts
export const REEL_THEME = "github-dark";
export const GRAMMAR_SET: readonly string[] = [
  "typescript", "tsx", "javascript", "jsx", "python", "go", "rust", "java", "kotlin",
  "csharp", "ruby", "php", "swift", "c", "cpp", "json", "markdown", "yaml", "toml",
  "html", "css", "scss", "sql", "shellscript", "powershell", "xml",
]; // + "text" (built into Shiki, no grammar module)
export function resolveGrammar(language: string | undefined): string; // in set ? language : "text"
export function getReelHighlighter(): Promise<HighlighterCore>;     // memoized singleton
// createHighlighterCore({
//   themes: [import("shiki/themes/github-dark.mjs")],
//   langs: GRAMMAR_SET.map(id => LANG_LOADERS[id]()),   // static map of import() thunks
//   engine: createJavaScriptRegexEngine(),
// })
```

`use-highlighter.ts` returns `{ status: "loading" | "ready" | "failed"; highlighter?: HighlighterCore }`. Any rejection maps to `failed` (Requirement 8.6, 8.7).

```ts
// reels/prepare-code.ts
export interface PreparedCodeScene {
  kind: "tokens" | "plain";
  before: PositionedLine[] ; after: PositionedLine[];          // gutter numbers
  from: PositionedSegment[]; to: PositionedSegment[];          // empty for "plain"
  maxColumns: number; maxLines: number;
  bg?: string;
}
export function prepareReelCode(reel: Reel, highlighter: HighlighterCore | null): PreparedCode;
```

For each `code` scene:

1. Build `codeBefore = before.code.join("\n")` and `codeAfter = after.code.join("\n")`.
2. Resolve `lang = resolveGrammar(scene.language)` (Requirement 8.5).
3. With a highlighter:
   - `from = codeToKeyedTokens(h, codeBefore, { lang, theme: REEL_THEME })`;
   - `to = codeToKeyedTokens(h, codeAfter, { lang, theme: REEL_THEME })`;
   - `syncTokenKeys(from, to)`;
   - `layoutTokens` on each side.
4. Without a highlighter (status `failed`), the result is `kind: "plain"` (Requirement 8.7).

```ts
// reels/code-layout.ts
export interface PositionedSegment {
  key: string;        // token key + "#" + segment index
  text: string;       // verbatim, including "\t"
  line: number;       // 0-based
  column: number;     // visual column, tabs expanded to TAB_WIDTH stops
  width: number;      // visual columns
  color?: string;
}
export function layoutTokens(tokens: readonly KeyedToken[]): PositionedSegment[];
```

`layoutTokens` walks the tokens and tracks line and column:

- A `\n` in token content advances the line and resets the column.
- A tab segment gets `width = TAB_WIDTH - (column % TAB_WIDTH)`.
- Other characters each count as one column. Wide CJK and emoji glyphs are a known limitation of the `ch` grid.

```ts
// reels/code-frame.ts
export function transitionProgress(frame: number, durationInFrames: number): number;
// start = floor(D/3), end = floor(2D/3); end > start → interpolate(frame, [start, end], [0, 1], clamp)
// else frame >= start ? 1 : 0                                    (Requirement 8.1, 8.2)
export interface SegmentFrameState { key: string; text: string; line: number; column: number;
  width: number; opacity: number; color?: string }
export function tokenFrameStates(
  from: readonly PositionedSegment[], to: readonly PositionedSegment[], progress: number,
): SegmentFrameState[];
// matched keys: line/column lerp from→to, opacity 1, color = to.color
// leave-only:   opacity = 1 - clamp(progress / 0.5)
// enter-only:   opacity = clamp((progress - 0.5) / 0.5)
// Output order: `to` order, then leave-only segments in `from` order (stable, deterministic).
```

```ts
// reels/code-font.ts
export function codeFontSize(maxColumns: number, maxLines: number, gutterColumns: number): number;
// widthFit  = floor((REEL_WIDTH - 2*REEL_PADDING) / ((maxColumns + gutterColumns + 1) * 0.6))
// heightFit = floor(CODE_AREA_HEIGHT / (max(maxLines, 1) * CODE_LINE_HEIGHT))
// → clamp(min(widthFit, heightFit), MIN_CODE_FONT_SIZE, MAX_CODE_FONT_SIZE)   (Requirement 7.12)
```

`CodeTransition` renders:

- the scene `path` as a header (Requirement 8.3);
- a gutter that crossfades from the before line numbers (`before.startLine + i`) to the after line numbers (`after.startLine + i`), using the same progress;
- a code area with `position: relative; font-family: THEME.fontMono; font-size: <codeFontSize>px; white-space: pre; tab-size: 4`.

Each segment is a `<span style={{ position: "absolute", left: column + "ch", top: line * 1.5 + "em", width: width + "ch", opacity, color }}>{text}</span>`. At progress 0 this shows `before`, at progress 1 it shows `after`, and progress 1 holds through the final third (Requirement 8.1). Lines that are still too wide at 18 px are clipped by `overflow: hidden`.

`PlainCode` shows the `before` lines while progress < 0.5 and the `after` lines from then on. Both are uncolored `<pre>` text with the same gutter.

## Data Models

The Studio consumes the core-parser schema types unchanged: `ReelFeedManifest`, `Reel`, `Scene`, `CodeStep`, `ReelKind`, `ExclusionRecord`, `ParseIssue`, `ValidationError`, `RepoUrlErrorCode`, `FileMap`, `KiroFile`, `ParsedCommit`. The Studio-owned models are `CurrentFeed`, `LoadError`/`LoadResult`, `RepoTarget`/`RepoPayloads`/`FetchProgress`, `StudioState`/`StudioAction`, `PreparedCodeScene`/`PositionedSegment`/`SegmentFrameState`, and the constants above. All are in-memory only (Requirement 11.7).

### Kind labels and order

| Reel_Kind | Kind_Label | Tab id |
| --- | --- | --- |
| (all) | `All` | `tab-all` |
| `commit-magic-move` | `Magic Move` | `tab-commit-magic-move` |
| `bugfix-story` | `Bugfix` | `tab-bugfix-story` |
| `spec-to-code` | `Spec → Code` | `tab-spec-to-code` |
| `steering-brain` | `Steering` | `tab-steering-brain` |
| `hook-xray` | `Hooks` | `tab-hook-xray` |

### Demo fixtures (Requirement 3.2–3.7)

The fixtures are designed to drive `buildReelFeed` into the required mix. All names are fictional, and all emails use `example.com`.

- **`DEMO_GIT_LOG`**: seven to eight commits by fictional authors (for example `Ada Demo <ada@example.com>`), each with hunks on `.ts`/`.tsx` code files.
  - Two commits whose first message line contains `fix` (for example `fix: clamp negative frame index`). These yield two `bugfix-story` reels.
  - At least two commits with logic hunks (`if`, `return`, `=>`) and neutral messages. These yield at least two `commit-magic-move` reels.
  - Commits whose messages name the demo specs `todo-sync` and `auth-flow` as whole words, linking them to two `spec-to-code` reels.
  - One commit that adds `src/config.ts` with a fictional connection string `postgres://demo:demo-password@db.example.com/app` and a `.env.example` line `API_KEY=sk-demo…`. Their redaction puts the Redaction_Mask into a code scene (Requirement 3.4).
- **`DEMO_KIRO_FILES`**:
  - `.kiro/specs/todo-sync/{requirements,tasks}.md` and `.kiro/specs/auth-flow/{requirements,tasks}.md`, with numbered acceptance criteria and partially checked tasks. These yield `requirement` and `task-progress` scenes.
  - One `.kiro/steering/demo-style.md` with `inclusion: fileMatch` front matter and one `.kiro/agents/demo-guide.md`. Together they yield exactly one `steering-brain` reel with `steering` and `agent` scenes.
  - One `.kiro/hooks/demo-hooks.json` with one command hook and one agent hook. This yields exactly one `hook-xray` reel.

The exact fixture text is tuned during implementation until the Demo_Feed tests pass (counts per kind, every Scene kind, mask present, `validateReelFeed` ok). Each fixture file stays at 250 lines or fewer. If more text is needed, it splits into `demo-git-log-a.ts` and `demo-git-log-b.ts`, which are concatenated.

## Correctness Properties

This spec contains no property-based tests (decision D8; the user asked for lightweight tests). The invariants below state the intended behavior. Each one is checked by example-based Vitest tests on representative inputs, not by fast-check.

### Property 1: Demo feed is valid, complete, and deterministic

For any two builds of the Demo_Feed, `serializeReelFeed` returns identical text. The manifest passes `validateReelFeed`, contains every Reel_Kind in the required counts and every Scene kind, and contains the Redaction_Mask.

**Validates: Requirements 3.3, 3.4, 3.5, 3.6**

### Property 2: Scene slots tile the reel

For any reel, `sceneSlots` returns slots where slot 0 starts at 0, each slot starts where the previous one ends, and the last slot ends at `reel.durationInFrames`.

**Validates: Requirements 7.1**

### Property 3: Navigation stays in bounds without wrapping

For any index and count ≥ 1, `stepIndex` returns a value in `[0, count - 1]`. At the first index, the previous step is the identity. At the last index, the next step is the identity.

**Validates: Requirements 4.3, 4.4, 4.6, 4.7**

### Property 4: Transition progress is frame-driven and monotonic

For any scene duration, `transitionProgress` is 0 before the middle third, 1 after it, and non-decreasing in the frame. At progress 0 the visible segments equal the `before` layout, and at progress 1 they equal the `after` layout.

**Validates: Requirements 8.1, 8.2**

### Property 5: Code text is verbatim

For any CodeStep, concatenating the segment texts of its layout line by line reproduces the original lines exactly, including tabs, leading whitespace, and `[REDACTED]`.

**Validates: Requirements 8.8**

### Property 6: Failed loads keep the Current_Feed

For any `load-failed` or `load-cancelled` action, the reducer returns a state whose `feed` is the previous `feed`.

**Validates: Requirements 9.9, 9.12, 9.13, 9.14, 9.15, 10.3, 10.6, 10.8**

### Property 7: Network requests stay on the allowed origin and within budget

For any valid Public_Repo_URL and stubbed responses, every request goes to `https://api.github.com` as a `GET` with `credentials: "omit"`, with no `Authorization` header. A fetch issues at most 37 requests. An invalid URL and page load issue zero requests.

**Validates: Requirements 9.4, 9.5, 9.6, 11.4**

### Property 8: Messages carry no content

For any LoadError or exclusion set, the formatted message lines contain no Validation_Error message text, no exclusion path or reason, and no raw URL input.

**Validates: Requirements 11.3**

## Error Handling

| Condition | Handling | Requirement |
| --- | --- | --- |
| Invalid Public_Repo_URL | `url-invalid` → inline error with `aria-describedby`, zero requests | 9.3 |
| Commit list 404 / rate limit / network / other HTTP | `load-failed` → `role="alert"` message, previous feed kept | 9.12–9.15 |
| Single commit or contents request fails, `mapCommitPayload` failure, `mapContentsPayload` without `file` | skip, increment `skippedCount`, continue | 9.11 |
| Rate limit on a commit or contents request | skip all remaining items without requests (DD8) | 9.11 |
| Tree request fails (not rate limit) | empty File_Map, one skipped item (DD9) | 9.11 |
| Tree request rate-limited | `rate-limited`, previous feed kept | 9.13 |
| Fetched feed has zero reels | feed set, status `No reels could be built from this repository` | 9.16 |
| User cancels / new load starts | `AbortController.abort()`, stale generation results dropped | 9.9, 9.10 |
| File > 5 MiB | no read, `File is larger than 5 MB` | 10.3 |
| `File.text()` rejects | `The file could not be read.` | 10.2 |
| Storyboard invalid | first 5 `<code> at <path>` lines + remaining count | 10.6 |
| git log with zero commits | `No commits found. Create the file with git log -p.` | 10.8 |
| git log with Parse_Issues | feed set, status reports issue count | 10.9 |
| Redaction exclusions | Exclusion_Summary with count only | 11.2, 11.3 |
| Highlighter loading | `Preparing code…` in place of the Player | 8.6 |
| Highlighter fails | plain monospaced CodeSteps | 8.7 |
| Unknown scene language | `text` grammar | 8.5 |
| Composition throws | Player `errorFallback` and outer `ReelErrorBoundary` show `This reel could not be rendered`. FeedView navigation is unaffected, because the boundary sits inside the card. | 6.8 |
| `matchMedia`, `scrollIntoView`, or `ResizeObserver` missing (tests, old browsers) | optional chaining and fallbacks: reduced motion false, no scroll | 6.5, 12.6 |

Core-parser functions never throw. Studio code wraps only the browser APIs that can throw or reject (`fetch`, `File.text`, `response.json`, the highlighter promise) and maps each failure to a typed result.

## Testing Strategy

The tests are lightweight, fast, and example-based. They use Vitest 4.1.12 in single-run mode (`vitest run`) with the jsdom environment, and tests sit next to their source (Requirement 13.1). There are no property-based tests and no `fast-check` (Requirement 13.7, D8). PBT is excluded by the user's choice. The invariants in Correctness Properties are covered by a few representative examples each.

### Test setup

- `vite.config.ts` adds `test.setupFiles: ["src/test-setup.ts"]`.
- `test-setup.ts` installs these stubs:
  - `window.matchMedia` (returns `matches: false`);
  - `Element.prototype.scrollIntoView` (a `vi.fn`);
  - `ResizeObserver` (a no-op class);
  - a global `fetch` that throws `"unexpected network request"`, so any accidental real request fails the test (Requirement 13.4).
- Tests that exercise fetching pass a `vi.fn` `fetchImpl` that returns canned `Response` objects.
- Component tests use `react-dom/client` `createRoot` plus `act`, as the existing `App.test.tsx` does. No new test library is added.
- Feed and ReelCard tests replace `ReelPlayer` with `vi.mock("./ReelPlayer")`. The ReelPlayer test mocks `@remotion/player` with a component that records its props. Tests therefore never depend on Player internals in jsdom.

### Test files

| Test file | Covers |
| --- | --- |
| `feed/load-demo.test.ts` | Demo_Feed: per-kind counts, every Scene kind, mask present, `validateReelFeed` ok, two builds serialize identically, fixtures use only `@example.com` emails (Requirements 3.1–3.7, 13.6) |
| `feed/load-git-log.test.ts` | small `git log -p` text → feed with source `git-log:<name>`; empty text → `no-commits`; text with a malformed hunk → `issueCount > 0` (Requirements 10.7–10.9, 13.2) |
| `feed/load-storyboard.test.ts` | valid narrated JSON → `storyboard-file` feed; invalid JSON and schema errors → `invalid-storyboard`; message formatting with 7 errors → 5 lines + `…and 2 more errors` (Requirements 10.4–10.6) |
| `feed/load-github.test.ts` | mapped commit/tree/contents payload fixtures → feed with `github:owner/repo`; a bad commit payload is skipped and counted (Requirements 9.7, 9.11, 13.2) |
| `feed/repo-fetcher.test.ts` | request order and paths, `per_page`, budget caps (12 listed → 10 fetched; 30 paths → 25), headers, `credentials: "omit"`, no Authorization, origin; 404 / 403+0 / 429+0 / network / 500 on list; tree rate limit; rate-limit short-circuit; abort mid-fetch (Requirements 9.4, 9.5, 9.8, 9.9, 9.11–9.15) |
| `feed/repo-target.test.ts` | `/tree/<ref>` handling (D3), invalid codes passthrough |
| `feed/file-loader.test.ts` | 5 MiB + 1 byte rejected without `text()` call; `.JSON` detection (D4) (Requirement 10.3, 10.4) |
| `feed/messages.test.ts` | every LoadError text; messages exclude ValidationError `message` and exclusion paths (Requirement 11.3) |
| `feed/use-feed-loader.test.tsx` | a new load aborts and discards the earlier one; cancel keeps the feed (Requirements 9.9, 9.10) |
| `ui/studio-reducer.test.ts` | feed-loaded resets filter/active; failures keep feed; `stepIndex` bounds; announcement text (Requirements 4.2, 4.6, 4.7, 4.9, 5.7) |
| `ui/FilterTabs.test.tsx` | order and labels with counts, ARIA roles, arrow wrap, Home/End, activation (Requirements 5.1–5.6) |
| `ui/FeedView.test.tsx` | one card per visible reel, ArrowDown/PageDown/ArrowUp/PageUp, buttons disabled at ends, position indicator, keys ignored in text fields, Space/K toggle call, empty-filter message, one Player mounted, scroll snap → active (Requirements 4.1–4.11, 5.8, 6.1, 6.6) |
| `ui/InputBar.test.tsx` | label texts, invalid URL → inline error + `aria-describedby` + zero fetch calls, Enter submits, Fetch/Cancel disabled states, file selection calls `loadFile`, Load Demo (Requirements 9.1–9.3, 9.8, 10.1, 3.8, 13.3, 13.5) |
| `ui/ReelCard.test.tsx` | poster fields, `Preparing code…`, error boundary message (Requirements 6.8, 8.6, 12.3) |
| `ui/ReelPlayer.test.tsx` | Player props: composition size/fps from constants, duration from reel, `controls`, `initialFrame` 0, `autoPlay` true / false under reduced motion, `initialVolume` set (Requirements 6.2–6.5, 11.7) |
| `App.test.tsx` | header text, Demo source label and count, Tab order of landmark controls, Narrated badge, Exclusion_Summary, zero `fetch` calls on mount (Requirements 2.1, 2.6, 3.1, 9.6, 10.10, 11.2, 12.2, 12.5, 13.5) |
| `theme/tokens.test.ts` | WCAG contrast ratios of token pairs (Requirement 2.3) |
| `reels/scene-timing.test.ts` | slots tile the reel (Requirement 7.1) |
| `reels/SceneView.test.tsx` | each Scene_View renders its fields, omits absent fields, renders narration caption, task progress text + progressbar values (Requirements 7.4–7.11, 13.3) |
| `reels/code-layout.test.ts` | tab expansion, newline handling, verbatim reconstruction incl. `[REDACTED]` (Requirement 8.8) |
| `reels/code-frame.test.ts` | progress at frames 0, D/3, D/2, 2D/3, D-1 and for D < 3; segment states at 0 and 1 (Requirements 8.1, 8.2) |
| `reels/code-font.test.ts` | short lines → max size; very long lines → 18 minimum (Requirement 7.12) |
| `reels/prepare-code.test.ts` | with a real highlighter limited to `typescript` (one test, created once): keys synced, unknown language → `text`; `null` highlighter → `plain` (Requirements 8.4, 8.5, 8.7) |
| `reels/constants.test.ts` | `REEL_WIDTH/HEIGHT/FPS` equal the demo manifest's `composition`; `GRAMMAR_SET` equals the expected 26 ids (Requirements 6.2, 7.3) |
| `boundaries.test.ts` | static checks over `import.meta.glob("./**/*.{ts,tsx}", { query: "?raw", eager: true })`, listed below |

`boundaries.test.ts` checks these rules:

- every Source_File has 250 lines or fewer and follows the naming rules;
- there are no imports of `@kiro-shorts/core-parser/` deep paths;
- `fetch(` appears only in `feed/github-client.ts`;
- non-test files under `reels/` contain no `Date`, `performance.now`, `Math.random`, `crypto`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `Intl`, or `toLocale` (Requirement 7.2);
- non-test files under `src/` contain no `localStorage`, `sessionStorage`, `indexedDB`, or `document.cookie`;
- there are no analytics, telemetry, or LLM SDK imports;
- `package.json` (read with `?raw`) has exact versions only, no `fast-check`, and `remotion` equal to `@remotion/player`.

These checks cover Requirements 1.1, 1.4, 1.5, 7.2, 11.4–11.7, and 13.7.

### Speed budget (Requirement 13.8)

- Only `prepare-code.test.ts` creates a real Shiki highlighter, with one grammar. Every other test uses the `plain` path or mocks.
- No test waits on real timers. The scroll debounce test uses `vi.useFakeTimers()`.
- The expected suite time is a few seconds, well under 30 s.

### Verification commands

Run `pnpm build`, `pnpm typecheck`, and `pnpm test` at the workspace root (Requirement 1.7).

## Open Questions

- **DD4 interpretation**: dynamically imported grammar chunks are same-origin app assets. If Requirement 11.4 should forbid those too, `highlighter.ts` can switch to static imports at the cost of a larger initial bundle. The rest of the design does not change.
- **Remotion License**: the maintainers should confirm that the project's use of Remotion fits the free tier, and decide whether to set `acknowledgeRemotionLicense`.
