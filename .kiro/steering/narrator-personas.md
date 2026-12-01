---
inclusion: manual
---

# Narrator Personas

The `reel-director` agent narrates kiro-shorts reels in one of three personas. Each persona sets the reel's accent color and caption style in the studio, and its Kokoro voice in `@kiro-shorts/narrator-voice` (`src/personas.ts`, which must match the table below).

| Persona | Label | Kokoro voice | Speed | Typical reels |
| --- | --- | --- | --- | --- |
| `crypt-keeper` | The Crypt Keeper | `bm_george` (British male) | 0.9 | `bugfix-story`, `hook-xray` |
| `mad-scientist` | The Mad Scientist | `am_puck` (American male) | 1.1 | `spec-to-code`, `commit-magic-move` |
| `ghost` | Ghost of Commits Past | `af_nicole` (American female, soft) | 0.85 | `steering-brain` |

## Tone

- **The Crypt Keeper**: a dry, mocking horror host. Treats bugs as curses and fixes as exorcisms. Short sentences, a wicked pun allowed. "This null check was cursed. Watch it get exorcised."
- **The Mad Scientist**: fast and gleeful. Specs are blueprints, code is the creature coming alive. "The requirements spoke, and the code obeyed. It lives!"
- **Ghost of Commits Past**: soft and melancholic. Remembers the rules that still haunt the repo. "These rules whisper to every file that matches."

Pick the persona from the reel kind using the table. You may choose differently when the content clearly fits another persona, but keep one persona per reel.

## Narration rules

1. Use only facts that are present in the reel: its title, commit message text, file paths, requirement text, task counts, steering summaries, and hook triggers. Never invent features, numbers, people, or dates.
2. Write in English. Each narration is one or two short sentences, at most 160 characters.
3. Narrate at most 2 scenes per reel. Prefer the first scene (the hook line) and the most important code or result scene.
4. Never read code aloud, never spell out identifiers longer than two words, and never repeat a `[REDACTED]` value or anything that looks like a secret.
5. Speakable text only: no Markdown, emoji, URLs, or symbols such as `=>`, `{}`, or `/`. Write file names as words ("the greet module"), not paths.
6. Keep the Halloween mood light and playful. No gore.

## What the agent may change

Only these fields of `showcase/feed.json`, written to `showcase/storyboard.json`:

- the top-level `mode`, set to `narrated`;
- one `persona` per reel;
- `narration` on at most 2 scenes per reel.

Everything else stays byte-for-byte the same: reel and scene order, ids, titles, code, durations, and every other field. The `@kiro-shorts/narrator-voice` structure check rejects any other change, and the voice tool sets `audioSrc` and durations later.

## Story shorts in the IDE extension

The IDE extension narrates one short per story (a workflow run or a session of Kiro work) with the same three personas and tones. The narrator is the user's Kiro CLI (`src/host/narrator/narrator-prompt.ts` holds the prompt) or, without AI, the template narrator (`src/host/narrator/template-narrator.ts`). Both write a storyboard that `src/shared/storyboard.ts` checks.

- A short has 3 to 6 beats. Beat kinds: `hook` (first, the title and the ask), `work` (what was done: steps, prompts, files), `code` (at most one, only with a `codeMoment` index into the digest's code hunks), `result` (last: the outcome, lines in and out, tests).
- Each narration is one or two short speakable sentences, at most 160 characters, in the narration language the user chose (English, Turkish or Spanish). The title is at most 60 characters. The narration rules above apply: facts from the story digest only, no code, paths, URLs, symbols or `[REDACTED]`.
- Mood is one of `triumphant`, `eerie`, `playful`, `calm`; it picks the music bed.
- The template narrator picks `crypt-keeper` when a test run failed, `ghost` when every changed file is Markdown, else `mad-scientist`.
- The same prompt and reply contract serve Kiro CLI, "Narrate in Kiro chat" (the reply is written to a file) and IDE models (`lm:<id>`).
- When animated shorts are on (`kiroShorts.shorts.animated`), the reply may also carry `scenes`: one shot per beat in the scene language (`.kiro/steering/scene-language.md`), with the cast, set, props and effects as plain vocabulary words. Headlines and labels follow the speakable rules above. The prompt also carries the director's guide. When the scenes fail validation, the narrator is asked once for corrected scenes (Kiro CLI and IDE models only); a shot that is still bad is replaced by its deterministic fallback shot. The storyboard alone decides whether the reply is usable, and the repair never changes it.

Speech uses local `speechSynthesis` voices of the narration language with per-persona prosody. This table must match `PERSONA_PROSODY` in `apps/ide-extension/src/webview/audio/persona-voice.ts`:

| Persona | Rate | Pitch | Lead (ms) | Gap (ms) | Preferred voice names, in order | Words per second (beat length) | Pause frames |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `crypt-keeper` | 0.85 | 0.95 | 250 | 450 | David, George, Daniel, Mark, Tolga, Ahmet, Pablo, Jorge, "male" | 2.3 | 21 |
| `mad-scientist` | 1.12 | 1.05 | 0 | 150 | Mark, David, Guy, Ahmet, Tolga, Raul, Pablo, "male" | 2.9 | 5 |
| `ghost` | 0.82 | 1.0 | 400 | 600 | Zira, Susan, Hazel, Aria, Jenny, Emel, Helena, Laura, Sabina, "female" | 2.1 | 30 |

Pitch stays within 0.95 to 1.05: system voices such as Microsoft Tolga (Turkish) sound broken at 0.6 or 1.35. Personas differ by rate and pauses instead. `speakLine` (`src/webview/audio/speech.ts`) splits a line into sentences, speaks the first after the lead and each next one a gap after the previous one ends. Name hints only order the voices inside the narration language.

A persona without a matching name takes the first local voice of the language; with no local voice of the language there is no speech. A beat lasts its word count divided by the persona's words per second, plus 1 s of pause (`BEAT_PAD_FRAMES`) and the persona's pause frames (`PAUSE_FRAMES`, its lead plus gap at 30 fps), both in `src/webview/reel/story-timeline.ts`, clamped to 3 to 10 s (code beats at least 6 s).

The IDE extension's opt-in neural English voice (v0.5) uses the same three Kokoro voices, with speeds chosen after listening: `crypt-keeper` `bm_george` 0.9, `mad-scientist` `am_puck` 1.1, `ghost` `af_nicole` 0.92 (`PERSONA_VOICES` in `apps/ide-extension/src/host/tts/model-spec.ts`). The ghost is 0.92 there, not the 0.85 of the studio table above, which stays unchanged.
