// Stage layout of the animated shots on the 1080x1920 canvas: where the
// floor is, where the three POSITIONS stand, and the style of a full-canvas
// SVG layer. Shared by the sets, the cast, the props and the effects.
import type { CSSProperties } from "react";
import type { Position } from "@kiro-shorts/scene-script";
import { REEL_HEIGHT, REEL_WIDTH } from "../constants";
/** viewBox of every full-canvas SVG layer. */
export const VIEW_BOX = `0 0 ${REEL_WIDTH} ${REEL_HEIGHT}`;
/** Where the back wall meets the floor. */
export const HORIZON_Y = 1300;
/** Where the cast stands (feet). Above the karaoke caption. */
export const FLOOR_Y = 1460;
/** Where props stand (base). */
export const PROP_Y = 1250;
/** Horizontal centre of a cast member at each position. */
export const CAST_X: Readonly<Record<Position, number>> = { left: 250, center: 540, right: 830 };
/** Horizontal centre of a prop at each position. */
export const PROP_X: Readonly<Record<Position, number>> = { left: 220, center: 540, right: 860 };
/** A full-canvas layer stacked over the ones before it. */
export const LAYER_STYLE: CSSProperties = {
  position: "absolute",
  left: 0,
  top: 0,
  width: REEL_WIDTH,
  height: REEL_HEIGHT,
  overflow: "visible",
  pointerEvents: "none",
};
/** `[0, 1, ..., n - 1]`. */
export function range(n: number): number[] {
  return Array.from({ length: Math.max(0, n) }, (_, i) => i);
}
/** A prefix that keeps SVG ids of one layer apart from other layers and personas. */
export function svgId(...parts: string[]): string {
  return `ks-${parts.join("-")}`;
}
