// apps/web-studio/src/theme/tokens.ts
// Single source of the studio's dark design tokens (Requirement 2.2).
// ThemeStyle turns these into `--ks-*` CSS custom properties for studio.css.
// The palette, fonts, and radii come from REEL_TOKENS of
// @kiro-shorts/reel-player, so the studio and its reels share one set of
// values; the spacing and layout sizes below are studio-only.
//
// Fonts are system stacks only: no remote or bundled web fonts (Requirement 11.5).
//
// Contrast (WCAG 2.x relative luminance), checked against the values below:
//   text      vs bg 16.02, surface 14.64, surfaceRaised 12.90  (>= 4.5)
//   textMuted vs bg  7.76, surface  7.09, surfaceRaised  6.25  (>= 4.5)
//   focus     vs bg  7.49, surface  6.85                       (>= 3)
// If a value changes, keep these pairs at or above the Requirement 2.3 ratios.
import { REEL_TOKENS } from "@kiro-shorts/reel-player";

export const THEME = {
  // Palette, font stacks (system fonts only), and radii
  ...REEL_TOKENS,

  // Spacing and layout sizes
  spaceXs: "4px",
  spaceSm: "8px",
  spaceMd: "12px",
  spaceLg: "16px",
  spaceXl: "24px",
  shellMaxWidth: "1200px",
  controlHeight: "36px",
  feedGap: "16px",
  fontSizeSm: "0.8125rem",
  fontSizeMd: "0.9375rem",
  fontSizeLg: "1.25rem",
} as const;

/** Name of one design token in {@link THEME}. */
export type ThemeToken = keyof typeof THEME;

/** The design token object type. */
export type Theme = typeof THEME;
