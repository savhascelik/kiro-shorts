/**
 * Persona voice table: the Kokoro voice, speaking speed, and display label of
 * each narrator Persona. `.kiro/steering/narrator-personas.md` describes the
 * same personas for the `reel-director` agent; keep the two in step.
 */
import type { Persona } from "@kiro-shorts/core-parser";

export interface PersonaVoice {
  /** Display name. */
  label: string;
  /** Kokoro voice id, confirmed against `KokoroTTS.list_voices()`. */
  voice: string;
  /** Kokoro speaking speed (1 is normal). */
  speed: number;
}

export const PERSONA_VOICES: Readonly<Record<Persona, PersonaVoice>> = Object.freeze({
  "crypt-keeper": { label: "The Crypt Keeper", voice: "bm_george", speed: 0.9 },
  "mad-scientist": { label: "The Mad Scientist", voice: "am_puck", speed: 1.1 },
  ghost: { label: "Ghost of Commits Past", voice: "af_nicole", speed: 0.85 },
});
