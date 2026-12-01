---
inclusion: fileMatch
fileMatchPattern: ["packages/reel-player/**", "apps/ide-extension/src/webview/reel/**"]
---

# Reel Rendering

This guidance applies to everything under `packages/reel-player/` and to the reel
compositions under `apps/ide-extension/src/webview/reel/`. Reels are interactive
9:16 vertical code stories played with `@kiro-shorts/reel-player`, our own MIT
player, and animated with `@shikijs/magic-move` on top of Shiki. Reel code must be
deterministic and must only ever see redacted content.

## Composition defaults

- Aspect ratio: **9:16** (vertical) for every reel.
- Default width: **1080** px.
- Default height: **1920** px (1080x1920).
- Default frame rate: **30 fps** (30 frames per second).
- Durations are expressed in frames (`durationInFrames`), never in milliseconds.

Keep these values in one shared constants module and import them; do not hard-code
them per composition.

```ts
export const REEL_WIDTH = 1080;
export const REEL_HEIGHT = 1920;
export const REEL_FPS = 30;
```

## Mounting and control with `@kiro-shorts/reel-player`

- Mount every reel composition through the `<Player>` component from
  `@kiro-shorts/reel-player`. Pass the composition as `component`, its props as
  `inputProps`, and set `compositionWidth`, `compositionHeight`, `fps`, and
  `durationInFrames` from the shared constants and the input data. Still frames
  use `<Thumbnail>` with `frameToDisplay`.
- Control playback (play, pause, seek, frame stepping) through the Player ref
  (`PlayerRef`: `play()`, `pause()`, `seekTo(frame)`), not through component state
  inside the composition.
- Inside a composition, read the current frame with `useCurrentFrame()` and the
  config with `useVideoConfig()`. Use `interpolate` and `Sequence` from
  `@kiro-shorts/reel-player` for timing.
- Narration audio is passed as `<Player audioTracks>` (`{ src, from,
  durationInFrames }[]`, built with `reelAudioTracks`), never rendered by a
  composition. While a track plays, the Player's clock follows that `<audio>`
  element's `currentTime`; otherwise it follows `requestAnimationFrame` time.
- The clock lives only in `packages/reel-player/src/player/`. Only that folder may
  use `requestAnimationFrame` or `performance.now`.
- Compositions under `packages/reel-player/src/reels/` and
  `apps/ide-extension/src/webview/reel/` are pure functions of
  `(frame, inputProps)`. They must not fetch data, read files, or hold side
  effects; all data arrives already parsed and redacted via `inputProps`.
- The reel canvas is content: persona accents, gradients, glow and window chrome
  are allowed. The 'theme colours only, no gradients, no emoji' rule applies to
  panel chrome (ide-extension.md), never to the canvas.

```tsx
<Player
  ref={playerRef}
  component={CodeStoryReel}
  inputProps={{ steps }}
  compositionWidth={REEL_WIDTH}
  compositionHeight={REEL_HEIGHT}
  fps={REEL_FPS}
  durationInFrames={steps.length * FRAMES_PER_STEP}
  controls
/>
```

## Code steps and token transitions with `@shikijs/magic-move`

- A reel is a sequence of code steps (for example, the before and after of a diff
  hunk). Each consecutive pair of steps becomes one token transition.
- Tokenize each step with Shiki and compute the transition with
  `@shikijs/magic-move` (`codeToKeyedTokens` / the Magic Move renderer), keyed so
  that unchanged tokens move and changed tokens fade in or out.
- Use a **fixed Shiki theme** per reel. The theme is chosen once from input data or a
  default and passed explicitly; never pick it from the system color scheme.
- Use **fixed language grammars** per reel. Load the exact set of grammars the reel
  needs up front; never auto-detect the language at render time.
- Create the Shiki highlighter once, with the fixed theme and grammar list, outside
  the per-frame render path. Tokenization happens before playback, not on each frame.
- Drive transition progress from the frame number (for example,
  `interpolate(frame, [start, end], [0, 1])`), not from Magic Move's own timers.

## Determinism

- Deterministic_Mode is the default. In Deterministic_Mode, identical inputs produce
  an identical sequence of frames: same input data, same theme, same grammars, same
  frame number means the same pixels.
- Reel code derives all timing and animation values from the **frame number** and the
  input data only.
- Disallowed inputs to reel rendering:
  - wall-clock time: `Date.now()`, `new Date()`, `performance.now()`, timers such as
    `setTimeout` / `setInterval` / `requestAnimationFrame` used for animation state;
  - unseeded randomness: `Math.random()`, `crypto.getRandomValues()`, or any random
    source not seeded from input data;
  - environment-dependent values: locale, time zone, viewport size, system theme,
    network responses.
- If variation is needed, use a seeded generator whose seed comes from input data
  (for example, the commit hash).

## Secret redaction

Every Secret is replaced with the redaction mask before content reaches Shiki
tokenization, `@kiro-shorts/reel-player`, or the Narrator. Nothing unredacted is ever
rendered, tokenized, cached for the Player, or written to a Storyboard_JSON file.

### Redaction mask

The Redaction_Mask is the fixed string:

```text
[REDACTED]
```

Always use this exact string. Do not vary it by category or length, so that the
masked output does not leak the length or type of the original value.

### Secret categories covered

- API keys (for example, provider keys such as `sk-...`, `AKIA...`, `ghp_...`).
- Access tokens and bearer tokens (including `Authorization: Bearer ...` headers).
- `.env` file values.
- Passwords in connection strings (for example,
  `postgres://user:password@host/db`).
- Private key material, including PEM-encoded private key blocks.

### Redaction rules

- **`.env` lines**: keep the variable name and replace only the value with the
  redaction mask. `API_KEY=abc123` becomes `API_KEY=[REDACTED]`.
- **Connection strings**: keep the scheme, user, host, and path; replace only the
  password. `postgres://app:hunter2@db:5432/app` becomes
  `postgres://app:[REDACTED]@db:5432/app`.
- **PEM private key blocks**: replace the entire block, including the header line
  (`-----BEGIN ... PRIVATE KEY-----`) and the footer line
  (`-----END ... PRIVATE KEY-----`), with a single redaction mask.
- **Deterministic**: redaction is deterministic. Identical input content produces
  identical redacted output. No randomness, hashing with random salts, or
  time-dependent behavior.
- **Fail closed**: if redaction fails for any content segment (a parse error, an
  unterminated PEM block, an unexpected encoding), that content segment is excluded
  from the reel rather than rendered unredacted.

### Where redaction lives

- Redaction logic resides in `packages/core-parser` (`@kiro-shorts/core-parser`).
  Reel code never implements its own secret detection.
- Reel code consumes only redacted content. Components in `src/reels/` accept
  already-redacted steps through `inputProps` and must not read raw diffs, raw
  `.kiro/` artifacts, or raw file contents.
- The Narrator receives only redacted content and writes its Storyboard_JSON from it.

## Checklist for reel changes

- [ ] Composition uses 9:16 at 1080x1920 and 30 fps from shared constants.
- [ ] Mounted through `<Player>` from `@kiro-shorts/reel-player`; controlled via `PlayerRef`.
- [ ] Shiki theme and grammars are fixed per reel and loaded up front.
- [ ] All timing comes from the frame number and input data.
- [ ] No wall-clock time, no `Math.random()`, no unseeded randomness.
- [ ] Canvas colours come from `REEL_TOKENS` and persona styles; no theme variables on the canvas.
- [ ] Input content is redacted by `core-parser` before it reaches the reel.
