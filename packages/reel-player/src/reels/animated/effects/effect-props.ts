// Props shared by the full-canvas effects of the animated shots.
import type { Palette } from "../palette";
export interface EffectProps {
  /** Frame local to the effect cue. */
  frame: number;
  /** Frames the effect lasts inside its beat. */
  length: number;
  palette: Palette;
  /** Seeds the particles (the script seed and the cue index). */
  seed: string;
}
/** Festive colours mixed with the accent by confetti and sparks. */
export const FESTIVE = ["#ffd85a", "#ff6bd6", "#5ad1ff", "#ffffff"] as const;
