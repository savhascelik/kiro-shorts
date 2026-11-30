// The fixed dark palette, fonts, and radii of every reel. A reel is the
// rendered video, so it never follows the host theme: the same input gives
// the same pixels in the web studio and in the IDE panel.
// apps/web-studio/src/theme/tokens.ts spreads these into its THEME.
// Fonts are system stacks only: no remote or bundled web fonts.
export const REEL_TOKENS = {
  bg: "#0d1117",
  surface: "#161b22",
  surfaceRaised: "#1f2630",
  border: "#30363d",
  text: "#e6edf3",
  textMuted: "#9da7b3",
  accent: "#a78bfa",
  focus: "#58a6ff",
  danger: "#ff7b72",
  codeBg: "#0b0f14",
  fontUi: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  fontMono: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
  radiusSm: "6px",
  radiusMd: "10px",
  radiusLg: "16px",
  radiusPill: "999px",
} as const;
