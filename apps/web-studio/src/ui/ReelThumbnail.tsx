/**
 * Reel_Thumbnail: a single still frame of a Reel for the playlist, rendered
 * with `<Thumbnail>` from `@remotion/player`. It never plays, so the
 * "one Player at a time" rule for the Feed_View still holds (Requirement 6.1).
 *
 * - The frame shown comes from the Reel data only (`thumbnailFrame`): late in
 *   the first Scene, after its fade-in and code transition have settled.
 * - Code is prepared once per Reel and Highlighter, never per frame (Requirement 8.4).
 *   A `null` Highlighter gives plain code (Requirement 8.7).
 * - Render errors show an empty frame; the error is never displayed (Requirement 11.3).
 */
import { useMemo } from "react";
import type { CSSProperties } from "react";
import { Thumbnail } from "@remotion/player";
import type { ErrorFallback } from "@remotion/player";
import type { Reel } from "@kiro-shorts/core-parser";
import type { HighlighterCore } from "shiki/core";
import { REEL_FPS, REEL_HEIGHT, REEL_WIDTH } from "../reels/constants";
import { prepareReelCode } from "../reels/prepare-code";
import { ReelComposition } from "../reels/ReelComposition";
import type { ReelInputProps } from "../reels/ReelComposition";

/** Share of the first Scene after which its still frame is taken. */
const FIRST_SCENE_SHARE = 0.85;

/** The frame a Reel's thumbnail shows, clamped into `[0, durationInFrames - 1]`. */
export function thumbnailFrame(reel: Reel): number {
  const first = reel.scenes[0]?.durationInFrames ?? reel.durationInFrames;
  const frame = Math.floor(first * FIRST_SCENE_SHARE);
  return Math.min(Math.max(frame, 0), Math.max(reel.durationInFrames - 1, 0));
}

const THUMBNAIL_STYLE: CSSProperties = Object.freeze({ width: "100%", height: "100%" });

const emptyFallback: ErrorFallback = () => null;

export interface ReelThumbnailProps {
  /** The Reel, redacted by core-parser. */
  reel: Reel;
  /** The ready Highlighter, or `null` for plain code. */
  highlighter: HighlighterCore | null;
}

export function ReelThumbnail({ reel, highlighter }: ReelThumbnailProps) {
  const inputProps = useMemo<ReelInputProps>(
    () => ({ reel, code: prepareReelCode(reel, highlighter) }),
    [reel, highlighter],
  );
  return (
    <Thumbnail
      component={ReelComposition}
      inputProps={inputProps}
      compositionWidth={REEL_WIDTH}
      compositionHeight={REEL_HEIGHT}
      fps={REEL_FPS}
      durationInFrames={reel.durationInFrames}
      frameToDisplay={thumbnailFrame(reel)}
      errorFallback={emptyFallback}
      style={THUMBNAIL_STYLE}
    />
  );
}
