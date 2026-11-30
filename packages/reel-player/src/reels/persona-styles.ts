// Narrator Persona styles: the accent color, caption font, and caption look
// of a narrated Reel (narrator-voice Requirement 8.5). Labels match
// `.kiro/steering/narrator-personas.md`. Plain data: no time or randomness.
import type { Persona } from "@kiro-shorts/core-parser";
import { REEL_TOKENS } from "./tokens";

export interface PersonaStyle {
  /** Display name, also shown in the playlist. */
  label: string;
  /** Accent of the caption border, the name tag, and the text shadow. */
  accent: string;
  /** Caption font stack. */
  fontFamily: string;
  fontStyle: "normal" | "italic";
  fontWeight: number;
  textTransform: "none" | "uppercase";
  letterSpacing: string;
}

export const PERSONA_STYLES: Readonly<Record<Persona, PersonaStyle>> = Object.freeze({
  "crypt-keeper": {
    label: "The Crypt Keeper",
    accent: "#ff8a3d", // pumpkin orange
    fontFamily: `Georgia, "Times New Roman", serif`,
    fontStyle: "normal",
    fontWeight: 700,
    textTransform: "none",
    letterSpacing: "0.01em",
  },
  "mad-scientist": {
    label: "The Mad Scientist",
    accent: "#8cff66", // reanimation green
    fontFamily: REEL_TOKENS.fontMono,
    fontStyle: "normal",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.02em",
  },
  ghost: {
    label: "Ghost of Commits Past",
    accent: "#b9c8ff", // pale spectral blue
    fontFamily: REEL_TOKENS.fontUi,
    fontStyle: "italic",
    fontWeight: 500,
    textTransform: "none",
    letterSpacing: "0.03em",
  },
});

/** The style of `persona`, or `undefined` for deterministic Reels. */
export function personaStyle(persona: Persona | undefined): PersonaStyle | undefined {
  return persona === undefined ? undefined : PERSONA_STYLES[persona];
}
