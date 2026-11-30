// Code font sizing that fits the longest line and all lines (Requirement 7.12).
// Pure and deterministic.

import {
  CODE_AREA_HEIGHT,
  CODE_LINE_HEIGHT,
  MAX_CODE_FONT_SIZE,
  MIN_CODE_FONT_SIZE,
  REEL_PADDING,
  REEL_WIDTH,
} from "./constants";

/** Approximate monospace glyph advance as a fraction of the font size. */
const CH_PER_PX = 0.6;

/**
 * Font size in composition px for a code area.
 *
 * widthFit  = floor((REEL_WIDTH - 2 * REEL_PADDING) / ((maxColumns + gutterColumns + 1) * 0.6))
 * heightFit = floor(CODE_AREA_HEIGHT / (max(maxLines, 1) * CODE_LINE_HEIGHT))
 * result    = clamp(min(widthFit, heightFit), MIN_CODE_FONT_SIZE, MAX_CODE_FONT_SIZE)
 */
export function codeFontSize(maxColumns: number, maxLines: number, gutterColumns: number): number {
  const columns = Math.max(maxColumns, 0) + Math.max(gutterColumns, 0) + 1;
  const widthFit = Math.floor((REEL_WIDTH - 2 * REEL_PADDING) / (columns * CH_PER_PX));
  const heightFit = Math.floor(CODE_AREA_HEIGHT / (Math.max(maxLines, 1) * CODE_LINE_HEIGHT));
  const size = Math.min(widthFit, heightFit);
  if (!Number.isFinite(size)) return MIN_CODE_FONT_SIZE;
  return Math.min(MAX_CODE_FONT_SIZE, Math.max(MIN_CODE_FONT_SIZE, size));
}
