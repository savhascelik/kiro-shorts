// Props shared by the three cast characters. Each character is drawn with
// its feet at (0, 0) facing +x, about 580 px tall at scale 1.
import type { ReactNode } from "react";
import type { Expression } from "@kiro-shorts/scene-script";
import type { Pose } from "./pose";
export interface CharacterProps {
  pose: Pose;
  expression: Expression;
  /** Eye openness in [0, 1]. */
  open: number;
  /** Mouth openness in [0, 1]. */
  talk: number;
  /** The character's own persona accent and glow (the same in every short). */
  accent: string;
  glow: string;
  /** Frame local to the cue, for the character's own ambient motion. */
  frame: number;
  /** Prefix of the character's SVG ids. */
  uid: string;
  /** Item drawn in the front hand, if any. */
  held: ReactNode;
}
