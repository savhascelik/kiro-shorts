/**
 * Validation of the narrated-only fields `persona` (Reel) and `audioSrc`
 * (Scene). Both are optional and, like `narration`, valid only when the
 * manifest `mode` is `narrated`.
 */
import { AUDIO_SRC_PATTERN, PERSONAS } from "./types.js";
import type { Persona, ReelMode } from "./types.js";
import { asEnum, asString, report } from "./validate-core.js";
import type { ValidationContext } from "./validate-core.js";

/** Validates a reel `persona`: a known Persona, in narrated mode only. */
export function validatePersona(
  ctx: ValidationContext,
  value: unknown,
  path: string,
  mode: ReelMode | undefined,
): Persona | undefined {
  if (mode === "deterministic") {
    report(ctx, path, "persona-in-deterministic-mode", "A persona is only allowed in narrated mode.");
  }
  return asEnum(ctx, value, path, PERSONAS, "invalid-value");
}

/** Validates a scene `audioSrc`: a plain `.wav` file name, in narrated mode only. */
export function validateAudioSrc(
  ctx: ValidationContext,
  value: unknown,
  path: string,
  mode: ReelMode | undefined,
): string | undefined {
  if (mode === "deterministic") {
    report(ctx, path, "audio-in-deterministic-mode", "Audio is only allowed in narrated mode.");
  }
  const text = asString(ctx, value, path);
  if (text !== undefined && !AUDIO_SRC_PATTERN.test(text)) {
    report(ctx, path, "invalid-audio-src", "Expected a plain .wav file name.");
  }
  return text;
}
