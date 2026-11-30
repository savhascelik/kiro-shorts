# Implementation Plan: narrator-voice

## Overview

Lean, four-layer plan: schema fields, the Voice_Package, the Kiro artifacts, then the studio. Every step keeps `pnpm build`, `pnpm typecheck`, and `pnpm test` passing at the workspace root. Tests are example-based and never load the Kokoro model or run git. Task 2.1 waits for decision O1 (eSpeak NG licence).

## Tasks

- [x] 1. Add the optional narrated fields to core-parser
  - [x] 1.1 Extend the schema with `persona` and `audioSrc`
    - Add `Persona`, `PERSONAS`, and `AUDIO_SRC_PATTERN` to `src/schema/types.ts`; add `persona?` to `Reel` and `audioSrc?` to `Scene`.
    - Add both keys to `REEL_KEYS` (after `title`) and `SCENE_KEYS` (after `narration`) in `keys.ts`.
    - Validate them in narrated mode only, with the codes from the design; export the new names from the package root.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_
  - [x] 1.2 Write the persona and audioSrc example tests
    - Create `test/schema/narrated-fields.test.ts`: valid values, unknown persona, bad file names (`../x.wav`, `a/b.wav`, `x.mp3`), both fields in deterministic mode, and an unchanged serialization of the Demo-style deterministic manifest.
    - _Requirements: 2.3, 2.4, 2.6, 10.3_

- [x] 2. Create the Voice_Package
  - [x] 2.1 Scaffold `packages/narrator-voice`
    - `package.json` (private, MIT, `type: module`, `exports` with `source` / `types` / `default`, scripts from the design), `tsconfig.json` extending the base, `THIRD_PARTY_NOTICES.md`.
    - `pnpm --filter @kiro-shorts/narrator-voice add --save-exact kokoro-js@1.2.1` and `-D --save-exact vitest@4.1.12`; add `@kiro-shorts/core-parser` as `workspace:*`. Add reported native packages to `pnpm.onlyBuiltDependencies`.
    - Add `node` to the allowed script executables in `.kiro/steering/tech.md` and list the package in `structure.md`.
    - _Requirements: 10.1, 6.7_
  - [x] 2.2 Move the repo reader and add `export`
    - Move `repoRoot`, `readGitLog`, `readKiroFiles` into `src/repo-input.ts`, add the showcase exclusions, and point `apps/web-studio/build/self-feed.ts` at the package (web-studio devDependency `workspace:*`).
    - Add `src/export-feed.ts` and the `export` CLI command writing `showcase/feed.json`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
  - [x] 2.3 Implement the Structure_Check, frames, WAV encoder, and personas
    - `structure-check.ts`, `frames.ts`, `wav.ts`, `personas.ts` as in the design. Problem lines carry only codes and indexes.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 6.3, 3.2_
  - [x] 2.4 Implement voicing and the CLI
    - `voice.ts` (Kokoro behind `Synthesizer`, confirm voice ids with `list_voices()`), `voice-feed.ts` (fit durations, set `audioSrc`, validate, prune stale WAVs), and `cli.ts` with `export`, `check`, `voice`, `finalize` and exit codes 0 / 1 / 3.
    - _Requirements: 6.1, 6.2, 6.4, 6.5, 6.6, 7.3, 7.4_
  - [x] 2.5 Write the Voice_Package tests
    - `structure-check.test.ts`, `frames.test.ts`, `wav.test.ts`, `personas.test.ts`, `voice-feed.test.ts` with a fake `Synthesizer`.
    - _Requirements: 10.2_

- [x] 3. Checkpoint: schema and voice tool
  - Run `pnpm build`, `pnpm typecheck`, and `pnpm test`; ask the user if questions arise.

- [x] 4. Add the Kiro artifacts and generate the showcase input
  - [x] 4.1 Write the persona steering and the reel-director agent
    - `.kiro/steering/narrator-personas.md` (`inclusion: manual`) and `.kiro/agents/reel-director.md` as in the design.
    - _Requirements: 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 4.4, 4.5_
  - [x] 4.2 Create the finalize hook
    - Use `createHook`: `SubagentStop`, matcher `^reel-director$`, the build-and-finalize command from the design.
    - _Requirements: 7.1, 7.2_
  - [x] 4.3 Export `showcase/feed.json`
    - Run the `export` command after 4.1 and 4.2, so the feed includes the new agent and hook.
    - _Requirements: 1.2, 1.3_

- [x] 5. Play the showcase in the studio
  - [x] 5.1 Load the Showcase_Feed
    - `src/feed/load-showcase.ts`, the `showcase` Feed_Source label, the start order in `App.tsx`, and `loadSelf` preferring the Showcase.
    - _Requirements: 8.1, 8.2, 8.3_
  - [x] 5.2 Play audio and apply persona styles
    - `reels/persona-styles.ts`, persona accent and caption style, `audioBase` in `ReelInputProps`, Remotion HTML5 audio per scene slot, persona label in the playlist.
    - _Requirements: 8.4, 8.5, 8.6_
  - [x] 5.3 Add the Mute_Button
    - `ui/MuteButton.tsx`, `muted` state in `FeedView`, the button on the active `ReelCard`, and `ReelPlayer` with `initialVolume={1}`, `initiallyMuted`, `mute()` / `unmute()`.
    - _Requirements: 9.1, 9.2, 9.3, 9.4_
  - [x] 5.4 Write the studio tests
    - `load-showcase.test.ts`, `MuteButton.test.tsx`, a ReelPlayer prop check, and the bundle-isolation rule in `boundaries.test.ts`.
    - _Requirements: 10.4, 10.5_

- [x] 6. Checkpoint: studio
  - Run `pnpm build`, `pnpm typecheck`, and `pnpm test`; ask the user if questions arise.

- [ ] 7. Produce the narrated showcase (manual, in the user's Kiro session)
  - Invoke the `reel-director` agent; the hook checks and voices the storyboard. Commit `showcase/`, `src/showcase/narrated-feed.json`, and the WAV files, then listen in the dev server.
  - _Requirements: 4.5, 6.1, 7.2, 8.1_

## Notes

- No property-based tests and no new evidence-pack or hunk-id system (N1, N6).
- Kokoro is imported only in `packages/narrator-voice/src/voice.ts`; the studio never depends on it at runtime.
- Task 7 needs the user: the Narrator is opt-in and runs only inside their Kiro session.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3"] },
    { "id": 3, "tasks": ["2.4"] },
    { "id": 4, "tasks": ["2.5"] },
    { "id": 5, "tasks": ["3"] },
    { "id": 6, "tasks": ["4.1", "4.2", "5.1"] },
    { "id": 7, "tasks": ["4.3", "5.2", "5.3"] },
    { "id": 8, "tasks": ["5.4"] },
    { "id": 9, "tasks": ["6"] },
    { "id": 10, "tasks": ["7"] }
  ]
}
```
