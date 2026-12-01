// Colours of the animated shots, derived from a persona's PERSONA_STYLES
// accent, glow and backdrop so every set, prop and effect of a short is
// tinted by its narrator. Plain hex arithmetic: no theme or locale input.
import type { Persona } from "@kiro-shorts/core-parser";
import { PERSONA_STYLES } from "../persona-styles";
import { REEL_TOKENS } from "../tokens";
export interface Palette {
  persona: Persona;
  accent: string;
  /** The accent with alpha (PERSONA_STYLES glow). */
  glow: string;
  backdrop: string;
  /** Backdrop pushed toward black: floors and far shadows. */
  deep: string;
  /** Backdrop with a little accent: walls. */
  mid: string;
  /** Backdrop with more accent: highlights, trims and rims. */
  light: string;
  /** Near-black ink for outlines and hollows. */
  ink: string;
  text: string;
}
function channels(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1, 7), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}
function toHex(n: number): string {
  return Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0");
}
/** `#rrggbb` blended toward `b` by `t` in [0, 1]. */
export function mix(a: string, b: string, t: number): string {
  const x = channels(a);
  const y = channels(b);
  return `#${toHex(x[0] + (y[0] - x[0]) * t)}${toHex(x[1] + (y[1] - x[1]) * t)}${toHex(x[2] + (y[2] - x[2]) * t)}`;
}
/** `#rrggbb` with an alpha in [0, 1] appended (`#rrggbbaa`). */
export function alpha(hex: string, a: number): string {
  return `${hex.slice(0, 7)}${toHex(a * 255)}`;
}
/** The palette of a short narrated by `persona`. */
export function paletteOf(persona: Persona): Palette {
  const style = PERSONA_STYLES[persona];
  return {
    persona,
    accent: style.accent,
    glow: style.glow,
    backdrop: style.backdrop,
    deep: mix(style.backdrop, "#000000", 0.45),
    mid: mix(style.backdrop, style.accent, 0.14),
    light: mix(style.backdrop, style.accent, 0.42),
    ink: "#05070a",
    text: REEL_TOKENS.text,
  };
}
