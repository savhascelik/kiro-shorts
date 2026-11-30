// Shared reel composition and layout constants (reel-rendering.md).
// Every composition imports these instead of hard-coding sizes per reel.

/** Composition width in px (9:16 vertical). */
export const REEL_WIDTH = 1080;
/** Composition height in px (9:16 vertical). */
export const REEL_HEIGHT = 1920;
/** Composition frame rate (frames per second). */
export const REEL_FPS = 30;

/** Outer padding of every Scene_View, in composition px. */
export const REEL_PADDING = 48;

/** Smallest code font size in px (Requirement 7.12). */
export const MIN_CODE_FONT_SIZE = 18;
/** Largest code font size in px. */
export const MAX_CODE_FONT_SIZE = 40;
/** Code line height in em. Segment `top` is `line * CODE_LINE_HEIGHT` em. */
export const CODE_LINE_HEIGHT = 1.5;
/** Tab stop width in columns. */
export const TAB_WIDTH = 4;

/**
 * Vertical space reserved inside a code Scene for the path header (top) and
 * the bottom-anchored narration caption, in composition px.
 */
export const CODE_CHROME_HEIGHT = 480;

/**
 * Height available to the code area of a code Scene, in composition px:
 * the composition height minus top and bottom padding and the reserved
 * header and caption space (1920 - 96 - 480 = 1344).
 */
export const CODE_AREA_HEIGHT = REEL_HEIGHT - 2 * REEL_PADDING - CODE_CHROME_HEIGHT;
