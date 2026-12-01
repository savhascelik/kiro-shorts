---
inclusion: fileMatch
fileMatchPattern: ["packages/scene-script/**", "packages/reel-player/src/reels/animated/**"]
---

# Scene language

These rules apply to `packages/scene-script` (`@kiro-shorts/scene-script`) and to the animated library in `packages/reel-player/src/reels/animated/`. The scene language lets the narrator direct the visuals of a short as plain data. Model-written code is never executed: a scene script names characters, sets, props and effects from a fixed vocabulary, and the library draws them. The design records are `docs/ide-extension-v0-3.md` and `docs/ide-extension-v0-4.md`.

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

- `set`: `lab`, `crypt`, `graveyard`, `library`, `server-room`, `pumpkin-patch`, `haunted-hall`, `bell-tower`.
- `camera.move`: `static`, `push-in`, `pull-out`, `pan-left`, `pan-right`, `tilt-up`, `shake`, `whip-pan`, `zoom-punch`, `drift`.
- `who`: the three personas `crypt-keeper`, `mad-scientist`, `ghost`. `at`: `left`, `center`, `right`.
- `enter`: `none`, `walk-in`, `pop`, `fade`, `rise`, `drop`. `action`: `idle`, `talk`, `point`, `cheer`, `shrug`, `type`, `mix`, `dig`, `float`, `read`, `wave`, `facepalm`, `dance` (`wave` also talks). `expression`: `neutral`, `happy`, `smug`, `worried`, `shocked`, `spooky`.
- Prop `kind`: `code-window`, `test-tube`, `tombstone`, `file-stack`, `terminal`, `checkmark`, `bug`, `scroll`, `stat-counter`, `pumpkin`, `cauldron`, `crystal-ball`.
- `stat`: `files`, `added`, `removed`, `steps`, `turns`, `tests-passed`, `tests-failed`. Required for the `STAT_PROPS` (`stat-counter`, `file-stack`, `test-tube`, `tombstone`, `cauldron`), `null` for every other prop.
- Effect `kind`: `glow`, `sparks`, `fog`, `lightning`, `bubbles`, `confetti`, `bats`, `flash`, `iris`. `TRANSITION_EFFECTS` (`flash`, `iris`) are transitions into the shot: placed at `from` 0 and drawn without the 8-frame fade-in. Transitions are effects so the shot keys stay exact and v1 scripts stay valid.
- New values are only appended; nothing was removed, so every v0.3 script still validates.
- Limits: 1 to `MAX_SHOTS` 6 shots, cast 0 to 3 with unique `who` and unique `at`, props 0 to 4, effects 0 to 3. Frames are integers 0 to 300 counted from the start of the shot's beat; durations are integers 1 to 300. `label` is null or 1 to 24 characters, `headline` null or 1 to 40.

## One shot per beat

A script has exactly one shot per storyboard beat, in beat order. The storyboard keeps the title, persona, mood, narration, captions, beat timing and `codeMoment`; the script replaces only the beat visuals. The player clamps every cue to its beat's length.

- Numbers on screen come only from `SceneFacts` (files, added, removed, steps, turns, tests passed and failed) named by a prop's `stat`. The script never carries a number to display.
- Code appears only as the real, redacted code scene, through the `code-window` prop: at most once, and only in the `code` beat's shot.
- On-screen text is only `label` and `headline`.

## Validation

`src/validate.ts` never throws (every entry point is wrapped in `try/catch`):

- Exact keys on every object, enums from the vocabulary, integers in range, unique cast slots, the `code-window` rule above. The cue checks live in `src/validate-cues.ts` (`camera`, `castCue`, `propCue`, `effectCue`, each taking `(value, path, issues)`); `SafeText` is defined there.
- Text passes `isSceneText` (`src/safe-text.ts`: Unicode letters, marks, digits, spaces and `. , ! ? ' -`, at least one letter or digit, no leading or trailing space, no `http`, `https` or `www.`) and the caller's `isSafeText`. In the extension `isSafeText` is "`redactSecrets` leaves it unchanged".
- `validateShots(value, { beats, isSafeText, requireCode })` returns null unless `value` is an array of exactly `beats.length` entries; otherwise one entry per beat, the valid shot or null. It fails closed per shot. `requireCode` (default false) makes the code beat's shot need exactly one `code-window`; the extension's reply check (`validateAiReply`) passes true, so a directed code shot always shows the real code.
- `isSceneScript(value, beats)` is the full check used by the message guards (`isShort`, `isStoredShort`, `isChannelEntry`). It keeps "at most one" `code-window`, so v0.3 stored scripts still load.
- `shotIssues(value, ctx)` lists what is wrong, for the extension's repair round: at most `MAX_ISSUES` 12 issues of at most `MAX_ISSUE_CHARS` 160 characters, path-prefixed (`shots[1].props[0].kind: "x" is not in the vocabulary`; `shots: must have 4 shots, one per beat, not 3`). A value is echoed only when it matches `/^[a-z0-9-]{1,24}$/`, else "an invalid value". It never throws and returns an empty list when every shot is valid. The repair prompt feeds these issues back once (`.kiro/steering/ide-extension.md`).
- The extension validates the storyboard first; an invalid storyboard rejects the whole reply, an invalid shot only that shot.

## Fallback

`src/fallback.ts` is deterministic: same context, same script.

- `fallbackSceneScript(ctx)` builds a script from the storyboard beats, persona, mood and facts (it is `mergeShots([], ctx)`); `fallbackShot(beat, ctx, index, previous?)` one shot; `mergeShots(shots, ctx)` replaces each null with its fallback shot and passes the real previous shot's set.
- Seeded per-story variation: every pick comes from an FNV-1a hash of `${seed}#${index}#${slot}`; the seed is cut to 120 characters, an empty seed becomes `kiro-shorts`. Same story, same video; different stories, different videos.
- Sets come from per-persona pools (crypt-keeper: crypt, graveyard, bell-tower, haunted-hall; mad-scientist: lab, server-room, pumpkin-patch; ghost: library, haunted-hall, bell-tower) and never repeat the previous shot's set. The expression follows the mood.
- Hook: push-in, zoom-punch or drift; the narrator enters at the centre with pop, walk-in or drop (ghost: rise or fade) and talks; on some seeds a `flash` or `iris` at frame 0 for 24 frames. Work: pan-left, pan-right, whip-pan or tilt-up, a per-persona action (crypt-keeper dig or read, mad-scientist type or mix, ghost read or float), a file stack and a step or turn counter, a persona effect. Code: static or drift, the code window with glow, the narrator at the right pointing. Result: pull-out; cheer or dance with a test tube, a checkmark and confetti when tests passed (or added and removed counters with sparks when there were no tests), shrug or facepalm with a tombstone, a bug and lightning when they failed; `bats` for the eerie mood.
- The extension posts the narrator's script only when animated shorts are on and the reply carried valid scenes; otherwise the fallback script. Every posted short carries a script.

## Prompt vocabulary

`sceneVocabularyLines()` (`src/prompt-lines.ts`) generates the prompt's vocabulary from the arrays, so the narrator is told exactly what the validator accepts, including that `flash` and `iris` are transitions at `from` 0. The extension adds the rules, the director's guide and an example (`apps/ide-extension/src/host/narrator/narrator-scenes.ts`) only when `kiroShorts.shorts.animated` is on; the scenes come back in the same narrator call, with at most one repair call when they fail validation.

## Director's guide

`directorGuideLines()` (`src/director-guide.ts`) returns 13 prompt lines, each starting with `- `, without a heading (the extension adds "Director's guide:"). It only advises; the validator stays the rule, and every quoted word is a vocabulary value or a cue key.

- `SET_MOODS` names the moods each set suits; `setsForMood(mood)` lists them in vocabulary order.
- The lines cover sets by mood, camera rhythm per beat kind (never the same move twice in a row), how personas share the stage (the narrator leads, at most one cameo, side cast faces the middle, at most two in the code shot), openings (an entrance, a transition at frame 0, a teasing headline), endings (cheer or dance with confetti or sparks when tests passed, shrug or facepalm with a tombstone and lightning when they failed, else a wave goodbye and a checkmark) and variety (no set twice in a row, stagger `from` 0 to 40, short or null stat labels, which effects suit which moments).
- Keep it at most 14 lines; a new vocabulary value may get a mention when it has a clear use.

## Library contract

The interpreter `AnimatedShot` and its library live in `packages/reel-player/src/reels/animated/` (`sets/`, `cast/`, `props/`, `effects/`, plus `rng.ts`, `motion.ts`, `camera.ts`, `palette.ts`, `layout.ts`). `.kiro/steering/reel-rendering.md` applies in full.

- Pure functions of (frame, props): no `Date`, `performance.now`, `Math.random`, `crypto`, timers, `Intl` or `toLocale*`. Randomness only from `seeded(seed)` (mulberry32 over `hashString`). The reel-player source guard enforces it.
- Drawn in code as SVG at 1080x1920. No image, font or audio assets.
- Colours from `PERSONA_STYLES` and `REEL_TOKENS` through `paletteOf(persona)`; glow filters, squash-and-stretch, blinking, bobbing, camera moves and seeded particles are allowed on the canvas.
- SVG ids are deterministic (`svgId`, `ks-<layer>-<persona>`), never `useId`, so identical input gives identical markup.
- Title and headline are drawn above the camera wrapper so text stays steady. The code window is always centred at 76 % scale and the cast shrinks to `CODE_CAST_SCALE` 0.55 in a code shot. The terminal draws bars only, never invented command text.
- Stat props draw the grouped number (`data-testid="stat-value"`), its unit in the short's language directly under it (`StatUnit.tsx`, `data-testid="stat-unit"`) and the cue label, when set, in the pill below (`data-testid="prop-label"`; `propLabel(cue)` returns only the cue label). `props/stat-units.ts`: `STAT_UNITS` for `en`, `tr`, `es`, `statUnit(stat, value, language)` (singular for 1, unknown language falls back to `en`) and `formatCount(n, language)` (`,` for en, `.` for tr and es, grouped by hand, no `Intl`). `AnimatedShot` and `PropLayer` take `language` (default `en`); the extension passes `storyboard.language`. A number never appears without its unit.
- DOM markers for tests: `data-testid="animated-shot"`, `data-layer`, `data-set`, `data-cast`, `data-action`, `data-character`, `data-expression`, `data-prop`, `data-effect`.

## Adding a vocabulary value

1. Add the value to its array in `packages/scene-script/src/vocabulary.ts` (and to `STAT_PROPS` if a new prop shows a number).
2. Extend `validate.ts` only if the value has a new rule; enums follow the arrays.
3. Decide whether `fallback.ts` uses it (and whether the director's guide mentions it); the fallback must still pass `isSceneScript` and keep the no-repeated-set rule.
4. The prompt lines follow the arrays; check the `prompt-lines` test and the extension's example scenes.
5. Draw it in the library: a component in the matching `animated/` folder, wired into `SetLayer`, `CastMember`/`pose.ts`, `PropLayer` or `EffectLayer`.
6. Tests: `packages/scene-script/test/` (validate, the never-throws property, fallback) and `packages/reel-player/test/reels/animated/library.test.tsx` (renders at frames 0, 15 and 299, same frame gives the same markup).
7. Bumping `v` is a breaking change: stored shorts carry v1 scripts.
