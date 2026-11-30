# Requirements Document

## Introduction

This spec adds a lean, opt-in Narrator with voice to kiro-shorts, and uses it to ship a narrated showcase of this repository's own history as the web studio's opening feed.

The structure is hybrid. `@kiro-shorts/core-parser` stays the only producer of reel content: it builds a deterministic feed from this repository's real `git log -p` and `.kiro/` files with the existing `buildReelFeed`. A native Kiro custom subagent, `reel-director`, only adds a persona per reel and narration text per scene; it never changes code or reel structure. A small check proves that. A separate Node tool turns the narration into speech with Kokoro (`kokoro-js`, q8), measures each clip from its sample count, and stretches scene durations to fit. The studio plays the result with a visible mute/unmute button.

Scope decisions, agreed with the user:

- N1: No new evidence-pack or hunk-id system. The Narrator reads the deterministic feed JSON that `buildReelFeed` already produces.
- N2: The schema gains only two optional fields: `persona` on a reel (accent color and caption style) and `audioSrc` on a scene. Both are valid only in narrated mode. `SCHEMA_VERSION` stays `1`.
- N3: Three personas: `crypt-keeper`, `mad-scientist`, and `ghost`.
- N4: Kiro artifacts are limited to one steering file (`.kiro/steering/narrator-personas.md`), one agent (`.kiro/agents/reel-director.md`), and one hook in `.kiro/hooks/`. No second editor agent and no power package.
- N5: Speech synthesis runs only in Node, in its own workspace package. Kokoro never enters the web-studio bundle.
- N6: Tests stay lightweight and example-based. No new property-based tests.

Open decision (must be confirmed before implementation):

- O1: `kokoro-js` depends on `phonemizer`, which ships eSpeak NG compiled to WebAssembly. eSpeak NG is GPL-3.0. The tool package is private, never published, and never bundled into the studio; only its generated audio is committed. The user must accept this dev-time dependency, recorded in a third-party notice, or choose another engine.

## Glossary

Terms from the core-parser-engine and web-studio-feed specs keep their meaning: Core_Parser, ReelFeedManifest, Reel, Scene, Narrator, Storyboard_JSON, Deterministic_Mode, Redaction_Mask, Studio, Feed_View, Reel_Player, Self_Feed, Demo_Feed, Current_Feed.

- **Voice_Package**: the workspace package `@kiro-shorts/narrator-voice` under `packages/narrator-voice`.
- **Showcase_Feed_Input**: `showcase/feed.json`, the deterministic feed of this repository, written by the Voice_Package `export` command.
- **Director_Storyboard**: `showcase/storyboard.json`, the Showcase_Feed_Input plus personas and narration, written by the Reel_Director.
- **Reel_Director**: the custom subagent defined by `.kiro/agents/reel-director.md`.
- **Persona**: one of `crypt-keeper`, `mad-scientist`, `ghost`.
- **Structure_Check**: the Voice_Package check that the Director_Storyboard changed nothing but narrated-only fields.
- **Voiced_Feed**: `apps/web-studio/src/showcase/narrated-feed.json`, the Director_Storyboard with `audioSrc` and voice-fitted durations.
- **Showcase_Audio**: the WAV files under `apps/web-studio/public/showcase/audio/`.
- **Showcase_Feed**: the Voiced_Feed loaded as the Studio's Current_Feed.
- **Mute_Button**: the visible mute/unmute control on the active Reel_Card.

## Requirements

### Requirement 1: Deterministic showcase input

**User Story:** As a maintainer, I want the Narrator to start from this repository's real deterministic feed, so that every reel it narrates comes from real commits and Kiro files.

#### Acceptance Criteria

1. THE Voice_Package `export` command SHALL read this repository's newest commits with `git log -p` and its `.kiro/` specs, steering, hooks, and agents files, using the same reader as the Self_Feed.
2. THE `export` command SHALL build the feed with the existing core-parser pipeline (`parseGitLog`, `redactCommits`, `redactKiroFiles`, `parseRedactedArtifacts`, `buildReelFeed`) and write `serializeReelFeed` output to `showcase/feed.json`.
3. WHEN `export` runs twice on the same HEAD and working tree, THE Voice_Package SHALL write byte-identical `showcase/feed.json` files.
4. THE commit reader SHALL exclude `showcase/**`, `apps/web-studio/src/showcase/**`, `apps/web-studio/public/showcase/**`, `pnpm-lock.yaml`, and `dist` output from the history.

### Requirement 2: Optional persona and audio fields

**User Story:** As a studio developer, I want the schema to carry a persona and an audio clip reference, so that narrated reels can be styled and voiced without a new format.

#### Acceptance Criteria

1. THE Core_Parser schema SHALL add an optional Reel field `persona` whose value is one of `crypt-keeper`, `mad-scientist`, or `ghost`.
2. THE Core_Parser schema SHALL add an optional Scene field `audioSrc` whose value is a plain file name matching `^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\.wav$`.
3. IF a manifest in `deterministic` mode carries `persona` or `audioSrc`, THEN `validateReelFeed` SHALL report a Validation_Error for each such field.
4. IF `persona` is not a known Persona or `audioSrc` does not match the file-name pattern, THEN `validateReelFeed` SHALL report a Validation_Error at that field's path.
5. THE `serializeReelFeed` key order SHALL place `persona` after `title` on a Reel and `audioSrc` after `narration` on a Scene.
6. THE `SCHEMA_VERSION` SHALL remain `1`, and every existing valid manifest SHALL stay valid.

### Requirement 3: Persona steering

**User Story:** As a narrator author, I want the personas written down once, so that the agent, the voice tool, and the studio agree on them.

#### Acceptance Criteria

1. THE repository SHALL contain `.kiro/steering/narrator-personas.md` with `inclusion: manual` front matter, 250 lines or fewer.
2. THE steering file SHALL describe, for each Persona, its tone, typical Reel kinds, Kokoro voice id, and speaking speed.
3. THE steering file SHALL state that narration uses only facts present in the reel, is at most 160 characters per scene, is English, and never repeats code or secrets.

### Requirement 4: Reel director agent

**User Story:** As a maintainer, I want a Kiro subagent that writes the storyboard, so that narration is created inside my own Kiro session without API keys.

#### Acceptance Criteria

1. THE repository SHALL contain `.kiro/agents/reel-director.md`, a Markdown agent with single-line front matter (`name: reel-director`, `description`, `tools: ["read", "write"]`, `resources`) and a system prompt body that limits its output to `showcase/storyboard.json`. The front matter stays within core-parser's flat front-matter subset, so the agent also appears in the Steering reel; nested `permissions` rules are therefore not used.
2. THE Reel_Director SHALL read `showcase/feed.json` and the persona steering file, and SHALL write `showcase/storyboard.json`.
3. THE Reel_Director SHALL set `mode` to `narrated`, set one `persona` on every Reel, and add `narration` to at most 2 Scenes per Reel.
4. THE Reel_Director SHALL change no other field, and SHALL NOT add, remove, or reorder Reels or Scenes.
5. THE Reel_Director SHALL run only when the user explicitly invokes it.

### Requirement 5: Structure check

**User Story:** As a maintainer, I want proof that the agent did not alter code, so that the narrated showcase shows exactly what the deterministic feed shows.

#### Acceptance Criteria

1. THE Structure_Check SHALL compare the Director_Storyboard with the Showcase_Feed_Input after removing `mode`, `persona`, `narration`, and `audioSrc`, and SHALL pass only when both are deep-equal.
2. THE Structure_Check SHALL fail WHEN the Director_Storyboard does not pass `parseReelFeedJson`, is not in narrated mode, or has a Reel without `persona`.
3. THE Structure_Check SHALL fail WHEN a Reel has more than 2 narrated Scenes or a narration longer than 160 characters.
4. WHEN the Structure_Check fails, THE Voice_Package SHALL print one line per problem with the reel index, scene index, and problem code, and SHALL NOT print narration text, code, or file content.

### Requirement 6: Voice synthesis

**User Story:** As a viewer, I want natural English narration, so that the reels feel like real shorts instead of slides.

#### Acceptance Criteria

1. THE Voice_Package `voice` command SHALL run only after a passing Structure_Check, in Node, with `kokoro-js` and the `q8` model.
2. THE `voice` command SHALL synthesize every narrated Scene with the Kokoro voice and speed of its Reel's Persona, and SHALL write one 16-bit PCM mono WAV file per Scene into the Showcase_Audio folder.
3. THE `voice` command SHALL compute each clip's length in frames as `ceil(samples × 30 / samplingRate) + 15` from the sample array Kokoro returns.
4. THE `voice` command SHALL set each narrated Scene's `durationInFrames` to the larger of its current value and its clip length, set its `audioSrc`, and set each Reel's `durationInFrames` to the sum of its Scene durations.
5. THE `voice` command SHALL write the result to the Voiced_Feed only after it passes `validateReelFeed`, and SHALL delete Showcase_Audio files that the Voiced_Feed no longer references.
6. THE `voice` command SHALL send no repository content over the network; the only network access is the one-time Kokoro model download.
7. THE Voice_Package SHALL never be a dependency that enters the web-studio browser bundle.

### Requirement 7: Finalize hook

**User Story:** As a maintainer, I want validation and voicing to happen automatically when the director finishes, so that a bad storyboard is sent back to the agent.

#### Acceptance Criteria

1. THE repository SHALL contain a `SubagentStop` hook in `.kiro/hooks/` whose matcher selects only `reel-director`.
2. THE hook SHALL build the Voice_Package and run its `finalize` command (Structure_Check, then `voice`).
3. WHEN the Structure_Check fails, THE `finalize` command SHALL exit with code 1 and its problem lines on stderr, so Kiro asks the Reel_Director to fix the storyboard.
4. WHEN voicing fails after a passing Structure_Check, THE `finalize` command SHALL exit with code 3 so the agent is not asked to retry.

### Requirement 8: Showcase in the studio

**User Story:** As a judge opening the studio, I want to hear this repository tell its own story, so that the first seconds explain the project.

#### Acceptance Criteria

1. WHEN the Studio starts and a Voiced_Feed passes `parseReelFeedJson` with at least one Reel, THE Studio SHALL set the Showcase_Feed as the Current_Feed; otherwise it SHALL fall back to the Self_Feed, then the Demo_Feed.
2. THE Studio SHALL label the Showcase_Feed source `Showcase` and show the existing `Narrated` badge.
3. THE `This Repo` button SHALL load the Showcase_Feed when it exists, otherwise the Self_Feed.
4. WHILE a Scene with `audioSrc` is on screen, THE Reel_Composition SHALL play that clip from the same-origin Showcase_Audio folder in sync with the frame, with the base URL passed in through `inputProps`.
5. WHERE a Reel has a `persona`, THE Reel_Composition SHALL use that Persona's accent color and caption style, and the playlist item SHALL show the Persona name.
6. THE Reel_Composition SHALL stay a pure function of the frame and `inputProps`.

### Requirement 9: Mute and unmute

**User Story:** As a viewer, I want a visible sound button, so that I can turn narration on despite the browser's autoplay rules.

#### Acceptance Criteria

1. WHILE the active Reel has at least one Scene with `audioSrc`, THE Reel_Card SHALL show a Mute_Button over the Reel_Player.
2. THE Studio SHALL start muted, and THE Mute_Button SHALL toggle sound with `aria-pressed` and the labels `Unmute narration` and `Mute narration`.
3. THE mute state SHALL stay in memory only, apply to the next active Reel, and never be written to browser storage.
4. THE Reel_Player SHALL set `initialVolume` so Remotion never persists volume to `localStorage`.

### Requirement 10: Package, boundaries, and tests

**User Story:** As a contributor, I want the voice tool to follow the workspace rules and stay cheap to test.

#### Acceptance Criteria

1. THE Voice_Package SHALL declare `"license": "MIT"`, extend `tsconfig.base.json`, pin every direct dependency exactly, and include a third-party notice for eSpeak NG (GPL-3.0) and Kokoro (Apache-2.0).
2. THE Voice_Package tests SHALL cover the Structure_Check, the frame computation, the WAV encoder, and the Persona voice table without loading the Kokoro model.
3. THE Core_Parser tests SHALL contain example tests for valid and invalid `persona` and `audioSrc` values.
4. THE Studio tests SHALL cover the Showcase_Feed fallback and the Mute_Button.
5. `pnpm build`, `pnpm typecheck`, and `pnpm test` at the workspace root SHALL pass, and no test SHALL run git or download a model.
