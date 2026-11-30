# Design Document: narrator-voice

## Overview

The Narrator is a thin layer on top of the existing deterministic pipeline. core-parser still decides every reel, scene, and line of code. The `reel-director` agent writes words; Kokoro turns them into speech; the studio plays them. Each step writes a file the next step validates, so a mistake in one step can never reach the screen.

```mermaid
flowchart LR
  A[git log -p + .kiro/] -->|export| B[showcase/feed.json<br/>deterministic]
  B -->|reel-director agent| C[showcase/storyboard.json<br/>+ persona, narration]
  C -->|check| D{same structure<br/>as feed.json?}
  D -- no, exit 1 --> C
  D -- yes --> E[voice: Kokoro q8 in Node]
  E --> F[src/showcase/narrated-feed.json<br/>+ audioSrc, fitted durations]
  E --> G[public/showcase/audio/*.wav]
  F --> H[Studio start feed]
  G --> H
```

Design decisions:

- DD1 (N1): The Narrator's only input is `serializeReelFeed` output. There is no evidence pack; reel and scene indexes are the references.
- DD2 (N2): `persona` (Reel) and `audioSrc` (Scene) are optional, narrated-only fields, added through the existing key maps so `serializeReelFeed` and `validateReelFeed` pick them up. `audioSrc` is a bare file name; the studio owns the folder, so a storyboard can never point the Player at another origin.
- DD3: The agent writes `showcase/storyboard.json`; only the voice tool writes `narrated-feed.json`. The agent never edits durations, and the hook never watches its own output, so there is no loop.
- DD4: The Structure_Check is a pure function: strip narrated-only fields from both files, then deep-compare. Durations are part of the compared structure at this stage, because the agent must not touch them.
- DD5: The git and `.kiro/` reader moves from `apps/web-studio/build/self-feed.ts` into the Voice_Package (`repo-input.ts`), because a package and an app both need it (structure.md). `web-studio` takes it as a `workspace:*` devDependency and imports it only from `build/`, which the boundary test does not scan and the bundle never includes.
- DD6: Kokoro is imported only inside `src/voice.ts`, behind an injected `Synthesizer` interface, so tests, `export`, and `check` never load it.
- DD7: The studio starts muted and plays with `initialVolume={1}` plus `initiallyMuted`. Setting `initialVolume` keeps Remotion's volume persistence off (it only persists when `initialVolume` is undefined), so Requirement 11.7 of web-studio-feed still holds.

## Architecture

### Voice_Package: `packages/narrator-voice`

```text
packages/narrator-voice/
├── package.json          # @kiro-shorts/narrator-voice, private, MIT, type module
├── tsconfig.json         # extends ../../tsconfig.base.json, outDir dist
├── THIRD_PARTY_NOTICES.md
├── src/
│   ├── index.ts          # public: repo-input, structure-check, personas, frames, wav
│   ├── repo-input.ts     # readGitLog, readKiroFiles, repoRoot (moved from web-studio)
│   ├── export-feed.ts    # buildShowcaseFeedJson(gitLog, files): string
│   ├── personas.ts       # PERSONA_VOICES: persona -> { voice, speed, label }
│   ├── structure-check.ts# checkStoryboard(feedJson, storyboardJson): CheckProblem[]
│   ├── frames.ts         # clipFrames(samples, rate), fitDurations(manifest, clips)
│   ├── wav.ts            # encodeWav16(samples: Float32Array, rate): Uint8Array
│   ├── voice.ts          # Synthesizer interface + createKokoroSynthesizer()
│   ├── voice-feed.ts     # voiceStoryboard(manifest, synth, writeClip): manifest
│   └── cli.ts            # export | check | voice | finalize
└── test/                 # *.test.ts, vitest run, no model, no git
```

Scripts (cross-platform, `&&` only): `build` = `tsc`, `typecheck` = `tsc --noEmit`, `test` = `vitest run`, and `showcase:export`, `showcase:check`, `showcase:voice`, `showcase:finalize` = `node dist/cli.js <command>`. `node` is added to the allowed executables in `tech.md`.

Dependencies: `@kiro-shorts/core-parser` (`workspace:*`) and `kokoro-js` `1.2.1` (exact). Dev: `vitest` `4.1.12`. The `onnxruntime-node` and any other native install script that pnpm reports go into the root `pnpm.onlyBuiltDependencies`.

### Kiro artifacts

| File | Purpose |
| --- | --- |
| `.kiro/steering/narrator-personas.md` | `inclusion: manual`. Persona tone, Kokoro voice, speed, rules for narration. |
| `.kiro/agents/reel-director.md` | Markdown agent with single-line front matter: `tools: ["read", "write"]`, `resources` loading the steering file and `showcase/feed.json`. The prompt limits writes to `showcase/storyboard.json`. Nested `permissions.rules` are left out because core-parser's flat front-matter parser rejects them, which would drop the agent from the Steering reel. |
| `.kiro/hooks/reel-director-finalize.json` | Created with `createHook`. `SubagentStop`, matcher `^reel-director$`, command `pnpm --silent --filter "@kiro-shorts/narrator-voice..." build && node packages/narrator-voice/dist/cli.js finalize`. |

The agent file also produces an `agent` scene in the existing Steering reel, and the hook a Hooks reel, so the showcase narrates its own Narrator.

### Studio changes (`apps/web-studio`)

- `src/feed/load-showcase.ts`: `import.meta.glob("../showcase/narrated-feed.json", { query: "?raw", import: "default", eager: true })` (empty when the file is absent), validated with `parseReelFeedJson`, source `showcase`.
- `App.tsx` start order: Showcase, then Self, then Demo. `loadSelf` prefers the Showcase.
- `src/reels/persona-styles.ts`: `PERSONA_STYLES` with accent color, caption font, caption transform, and text shadow per Persona.
- `ReelComposition.tsx`: `ReelInputProps` gains `audioBase?: string`. A scene slot renders Remotion's HTML5 audio component (`Html5Audio`, or `Audio` if that is the 4.0.547 HTML5 export) with `src = audioBase + scene.audioSrc` inside its `Sequence`.
- `Caption.tsx` and scene accents take the Reel's `persona`.
- `ui/MuteButton.tsx`: `<button aria-pressed>` with `Unmute narration` / `Mute narration`.
- `FeedView.tsx` holds `muted` (default `true`) in state; `ReelCard` shows the button when the reel has audio; `ReelPlayer` takes `muted`, passes `initialVolume={1}` and `initiallyMuted`, and calls `mute()` / `unmute()` on change.
- `ReelPlaylist.tsx` shows the Persona label.
- `build/self-feed.ts` imports the reader from `@kiro-shorts/narrator-voice`.

## Components and Interfaces

```ts
// core-parser schema additions
export type Persona = "crypt-keeper" | "mad-scientist" | "ghost";
export const PERSONAS: readonly Persona[];
export const AUDIO_SRC_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\.wav$/;
interface Reel { /* … */ persona?: Persona }
interface Scene { /* … */ audioSrc?: string }
// New Validation_Error codes: "persona-in-deterministic-mode",
// "audio-in-deterministic-mode", "invalid-value" (unknown persona), "invalid-audio-src".

// narrator-voice
export const MAX_NARRATED_SCENES_PER_REEL = 2;
export const MAX_SCENE_NARRATION = 160;
export const TAIL_FRAMES = 15;

export interface CheckProblem {
  code: "invalid-storyboard" | "not-narrated" | "missing-persona"
      | "structure-changed" | "too-many-narrations" | "narration-too-long";
  reel?: number;
  scene?: number;
}
export function checkStoryboard(feedJson: string, storyboardJson: string): CheckProblem[];

export function clipFrames(sampleCount: number, samplingRate: number): number;
// ceil(sampleCount * 30 / samplingRate) + TAIL_FRAMES

export interface Synthesizer {
  synthesize(text: string, voice: string, speed: number):
    Promise<{ samples: Float32Array; samplingRate: number }>;
}
export function voiceStoryboard(
  manifest: ReelFeedManifest,
  synth: Synthesizer,
  writeClip: (fileName: string, wav: Uint8Array) => void,
): Promise<ReelFeedManifest>;
// File names: r<reel index, 2 digits>-s<scene index, 2 digits>.wav
```

`createKokoroSynthesizer()` calls `KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" })` once and `tts.generate(text, { voice, speed })`, returning `audio.audio` and `audio.sampling_rate`.

Persona table (voice ids confirmed with `tts.list_voices()` during implementation; fallback in parentheses):

| Persona | Label | Tone | Voice | Speed |
| --- | --- | --- | --- | --- |
| `crypt-keeper` | The Crypt Keeper | dry, mocking horror host; bugfix and hook reels | `bm_george` (`bm_lewis`) | 0.9 |
| `mad-scientist` | The Mad Scientist | fast, gleeful; spec-to-code and magic-move reels | `am_puck` (`am_michael`) | 1.1 |
| `ghost` | Ghost of Commits Past | soft, melancholic; steering reels | `af_nicole` (`bf_emma`) | 0.85 |

`finalize` exit codes: 0 success, 1 Structure_Check failed (problems on stderr), 3 voicing or I/O failed.

## Data Models

- `showcase/feed.json` and `showcase/storyboard.json` are committed, so the showcase can be regenerated and reviewed.
- `apps/web-studio/src/showcase/narrated-feed.json` is committed and bundled as text.
- `apps/web-studio/public/showcase/audio/rNN-sNN.wav` are committed, 24 kHz mono 16-bit PCM. With at most 2 narrated scenes per reel and 160 characters each, 15 reels stay around 6 MB.

## Correctness Properties

Checked with example-based tests (N6), not property-based tests.

1. Structure preservation: for any storyboard that passes `checkStoryboard`, stripping narrated-only fields gives the deterministic feed.
2. Duration fit: after `voiceStoryboard`, every narrated scene lasts at least its clip, no scene got shorter, and each reel lasts the sum of its scenes.
3. Schema compatibility: every manifest valid before this spec is still valid, and serializes to the same text.
4. Bundle isolation: no studio source imports `kokoro-js`, `@huggingface/transformers`, or `@kiro-shorts/narrator-voice`.
5. No storage: the mute state is never written to browser storage, and the Player always gets a numeric `initialVolume`.

## Error Handling

| Situation | Behavior |
| --- | --- |
| Agent changed code, durations, or order | `check` prints `structure-changed reel=R scene=S`, `finalize` exits 1, Kiro sends the agent back. |
| Storyboard is not valid JSON or schema | `invalid-storyboard` (codes only, no messages), exit 1. |
| Model download or synthesis fails | `finalize` prints a short reason, exits 3; the previous Voiced_Feed stays. |
| Voiced_Feed missing or invalid in the studio | Fall back to Self_Feed, then Demo_Feed. |
| Audio file fails to load | The Player keeps playing silently; captions still show. |

## Testing Strategy

- core-parser: one example test file for `persona` and `audioSrc` (valid, unknown persona, bad file name, deterministic mode), plus the existing suites unchanged.
- narrator-voice: `structure-check.test.ts`, `frames.test.ts`, `wav.test.ts` (RIFF header, length), `personas.test.ts`, `voice-feed.test.ts` with a fake `Synthesizer`.
- web-studio: `load-showcase.test.ts` (fallback), `MuteButton.test.tsx` (labels, `aria-pressed`, toggle), a `ReelPlayer` prop check for `initialVolume`/`initiallyMuted`, and the boundary test extended with the bundle-isolation rule.
- The real voice run is a manual step: invoke the agent, let the hook finalize, then listen in `pnpm --filter @kiro-shorts/web-studio dev`.

## Open Decisions

- O1 (requirements): accept eSpeak NG (GPL-3.0) as a dev-time, unpublished tool dependency with a notice, or pick another engine.
- O2: exact Kokoro voice ids, confirmed with `list_voices()`; the table above lists fallbacks.
