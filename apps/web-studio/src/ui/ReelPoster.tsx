/**
 * Reel_Poster (Requirement 6.1): the static face of every Reel_Card that is
 * not the Active_Reel. It shows the Kind_Label, the title, and the duration
 * as `<seconds>s`, where seconds = `Math.round(durationInFrames / REEL_FPS)`.
 * The Reel is already redacted by core-parser (Requirement 11.1).
 */
import type { Reel } from "@kiro-shorts/core-parser";
import { REEL_FPS } from "@kiro-shorts/reel-player";
import { KIND_LABELS } from "../feed/kind-labels";

/** Duration label of a Reel: `<seconds>s`. */
export function reelDurationLabel(durationInFrames: number): string {
  return `${Math.round(durationInFrames / REEL_FPS)}s`;
}

export interface ReelPosterProps {
  reel: Reel;
}

export function ReelPoster({ reel }: ReelPosterProps) {
  return (
    <div className="reel-poster">
      <span className="reel-poster__kind">{KIND_LABELS[reel.kind]}</span>
      <h2 className="reel-poster__title">{reel.title}</h2>
      <span className="reel-poster__duration">{reelDurationLabel(reel.durationInFrames)}</span>
    </div>
  );
}
