---
inclusion: fileMatch
fileMatchPattern: ["packages/scene-script/**", "packages/reel-player/src/reels/animated/**"]
---

# Scene language

These rules apply to `packages/scene-script` (`@kiro-shorts/scene-script`) and to the animated library in `packages/reel-player/src/reels/animated/`. The scene language lets the narrator direct the visuals of a short as plain data. Model-written code is never executed: a scene script names characters, sets, props and effects from a fixed vocabulary, and the library draws them. The design record is `docs/ide-extension-v0-3.md`.

## Schema (v1)

`src/types.ts` and `src/vocabulary.ts` define it; every value the validator accepts is in a `vocabulary.ts` array.

```text
SceneScript { v: 1, seed, shots: Shot[] }            # seed: 1 to 120 chars (the story id)
Shot        { set, camera, cast, props, effects, headline }
CameraCue   { move, from, durationInFrames }
CastCue     { who, at, enter, action, expression, from }
PropCue     { kind, at, from, stat, label }
EffectCue   { kind, from, durationInFrames }
```

- `set`: `lab`, `crypt`, `graveyard`, `library`, `server-room`.
- `camera.move`: `static`, `push-in`, `pull-out`, `pan-left`, `pan-right`, `tilt-up`, `shake`.
- `who`: the three personas `crypt-keeper`, `mad-scientist`, `ghost`. `at`: `left`, `center`, `right`.
- `enter`: `none`, `walk-in`, `pop`, `fade`, `rise`. `action`: `idle`, `talk`, `point`, `cheer`, `shrug`, `type`, `mix`, `dig`, `float`, `read`. `expression`: `neutral`, `happy`, `smug`, `worried`, `shocked`, `spooky`.
- Prop `kind`: `code-window`, `test-tube`, `tombstone`, `file-stack`, `terminal`, `checkmark`, `bug`, `scroll`, `stat-counter`.
- `stat`: `files`, `added`, `removed`, `steps`, `turns`, `tests-passed`, `tests-failed`. Required for the `STAT_PROPS` (`stat-counter`, `file-stack`, `test-tube`, `tombstone`), `null` for every other prop.
- Effect `kind`: `glow`, `sparks`, `fog`, `lightning`, `bubbles`, `confetti`.
- Limits: 1 to `MAX_SHOTS` 6 shots, cast 0 to 3 with unique `who` and unique `at`, props 0 to 4, effects 0 to 3. Frames are integers 0 to 300 counted from the start of the shot's beat; durations are integers 1 to 300. `label` is null or 1 to 24 characters, `headline` null or 1 to 40.

## One shot per beat

A script has exactly one shot per storyboard beat, in beat order. The storyboard keeps the title, persona, mood, narration, captions, beat timing and `codeMoment`; the script replaces only the beat visuals. The player clamps every cue to its beat's length.

- Numbers on screen come only from `SceneFacts` (files, added, removed, steps, turns, tests passed and failed) named by a prop's `stat`. The script never carries a number to display.
- Code appears only as the real, redacted code scene, through the `code-window` prop: at most once, and only in the `code` beat's shot.
- On-screen text is only `label` and `headline`.

## Validation

`src/validate.ts` never throws (every entry point is wrapped in `try/catch`):

- Exact keys on every object, enums from the vocabulary, integers in range, unique cast slots, the `code-window` rule above.
- Text passes `isSceneText` (`src/safe-text.ts`: Unicode letters, marks, digits, spaces and `. , ! ? ' -`, at least one letter or digit, no leading or trailing space, no `http`, `https` or `www.`) and the caller's `isSafeText`. In the extension `isSafeText` is "`redactSecrets` leaves it unchanged".
- `validateShots(value, { beats, isSafeText })` returns null unless `value` is an array of exactly `beats.length` entries; otherwise one entry per beat, the valid shot or null. It fails closed per shot.
- `isSceneScript(value, beats)` is the full check used by the message guards (`isShort`, `isStoredShort`, `isChannelEntry`).
- The extension validates the storyboard first; an invalid storyboard rejects the whole reply, an invalid shot only that shot.

## Fallback

`src/fallback.ts` is deterministic: same context, same script.

- `fallbackSceneScript(ctx)` builds a script from the storyboard beats, persona, mood and facts; `fallbackShot(beat, ctx, index)` one shot; `mergeShots(shots, ctx)` replaces each null with its fallback shot.
- Variation comes from an FNV-1a hash of `${seed}#${index}`; the seed is cut to 120 characters, an empty seed becomes `kiro-shorts`.
- The set follows the persona (crypt-keeper: crypt or graveyard; mad-scientist: lab or server-room; ghost: library); the expression follows the mood.
- Hook: push-in, the narrator enters at the centre and talks. Work: a pan, the narrator works at the left, a file stack and a step or turn counter, a persona effect. Code: the code window with glow, the narrator at the right pointing. Result: pull-out; a tombstone, a bug and lightning when tests failed, a test tube, a checkmark and confetti when tests passed, else added and removed counters with a checkmark and sparks.
- The extension posts the narrator's script only when animated shorts are on and the reply carried valid scenes; otherwise the fallback script. Every posted short carries a script.

## Prompt vocabulary

`sceneVocabularyLines()` (`src/prompt-lines.ts`) generates the prompt's vocabulary from the arrays, so the narrator is told exactly what the validator accepts. The extension adds the rules and an example (`apps/ide-extension/src/host/narrator/narrator-scenes.ts`) only when `kiroShorts.shorts.animated` is on; the scenes come back in the same single narrator call.

## Library contract

The interpreter `AnimatedShot` and its library live in `packages/reel-player/src/reels/animated/` (`sets/`, `cast/`, `props/`, `effects/`, plus `rng.ts`, `motion.ts`, `camera.ts`, `palette.ts`, `layout.ts`). `.kiro/steering/reel-rendering.md` applies in full.

- Pure functions of (frame, props): no `Date`, `performance.now`, `Math.random`, `crypto`, timers, `Intl` or `toLocale*`. Randomness only from `seeded(seed)` (mulberry32 over `hashString`). The reel-player source guard enforces it.
- Drawn in code as SVG at 1080x1920. No image, font or audio assets.
- Colours from `PERSONA_STYLES` and `REEL_TOKENS` through `paletteOf(persona)`; glow filters, squash-and-stretch, blinking, bobbing, camera moves and seeded particles are allowed on the canvas.
- SVG ids are deterministic (`svgId`, `ks-<layer>-<persona>`), never `useId`, so identical input gives identical markup.
- Title and headline are drawn above the camera wrapper so text stays steady. The code window is always centred at 76 % scale and the cast shrinks to `CODE_CAST_SCALE` 0.55 in a code shot. Stat labels are English; the terminal draws bars only, never invented command text.
- DOM markers for tests: `data-testid="animated-shot"`, `data-layer`, `data-set`, `data-cast`, `data-action`, `data-character`, `data-expression`, `data-prop`, `data-effect`.

## Adding a vocabulary value

1. Add the value to its array in `packages/scene-script/src/vocabulary.ts` (and to `STAT_PROPS` if a new prop shows a number).
2. Extend `validate.ts` only if the value has a new rule; enums follow the arrays.
3. Decide whether `fallback.ts` uses it; the fallback must still pass `isSceneScript`.
4. The prompt lines follow the arrays; check the `prompt-lines` test and the extension's example scenes.
5. Draw it in the library: a component in the matching `animated/` folder, wired into `SetLayer`, `CastMember`/`pose.ts`, `PropLayer` or `EffectLayer`.
6. Tests: `packages/scene-script/test/` (validate, the never-throws property, fallback) and `packages/reel-player/test/reels/animated/library.test.tsx` (renders at frames 0, 15 and 299, same frame gives the same markup).
7. Bumping `v` is a breaking change: stored shorts carry v1 scripts.
