// Persona voices: each narrator speaks with its own rate and pitch and
// prefers voices whose names fit the character. The pick never leaves the
// narration language: a persona without a matching name takes the first
// local voice of that language, and no voice of the language means silence.
import type { Persona } from "@kiro-shorts/core-parser";
import { voicesFor, type Prosody, type VoiceLike } from "./speech";
export interface PersonaProsody extends Prosody {
  /** Voice name hints, most wanted first. */
  prefer: readonly RegExp[];
}
export const PERSONA_PROSODY: Readonly<Record<Persona, PersonaProsody>> = Object.freeze({
  "crypt-keeper": {
    rate: 0.85,
    pitch: 0.6,
    prefer: [/\bdavid\b/i, /\bgeorge\b/i, /\bdaniel\b/i, /\bmark\b/i, /\bmale\b/i],
  },
  "mad-scientist": {
    rate: 1.12,
    pitch: 1.35,
    prefer: [/\bmark\b/i, /\bdavid\b/i, /\bguy\b/i, /\bmale\b/i],
  },
  ghost: {
    rate: 0.82,
    pitch: 1.15,
    prefer: [/\bzira\b/i, /\bsusan\b/i, /\bhazel\b/i, /\baria\b/i, /\bjenny\b/i, /\bfemale\b/i],
  },
});
/**
 * The voice of `persona` for `lang`: among the local voices of that language,
 * the first that matches the persona's most wanted name hint, else the first
 * of them; null when the language has no local voice.
 */
export function pickPersonaVoice<V extends VoiceLike>(voices: readonly V[], persona: Persona, lang: string): V | null {
  const candidates = voicesFor(voices, lang);
  for (const hint of PERSONA_PROSODY[persona].prefer) {
    const match = candidates.find((voice) => hint.test(voice.name));
    if (match !== undefined) return match;
  }
  return candidates[0] ?? null;
}
