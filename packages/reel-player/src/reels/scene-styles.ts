// Shared inline styles and frame-driven helpers for the Scene_Views.
// Sizes are composition pixels on the 1080x1920 canvas. Every value comes
// from REEL_TOKENS, the shared constants, the Scene kind, or the frame
// (Requirement 7.2): no time, randomness, timers, or locale APIs.
import type { CSSProperties } from "react";
import type { SceneKind } from "@kiro-shorts/core-parser";
import { interpolate } from "../player/interpolate";
import { REEL_TOKENS } from "./tokens";
import { REEL_PADDING } from "./constants";

/** Text wrapping used by every text element (Requirement 7.12). */
export const WRAP: CSSProperties = { whiteSpace: "pre-wrap", overflowWrap: "anywhere" };

/** Space kept free at the bottom of a Scene for the narration caption, in px. */
export const CAPTION_RESERVE = 360;

/** Accent color per Scene kind, drawn from the REEL_TOKENS palette. */
export const KIND_ACCENT: Readonly<Record<SceneKind, string>> = Object.freeze({
  problem: REEL_TOKENS.danger,
  code: REEL_TOKENS.focus,
  result: REEL_TOKENS.focus,
  requirement: REEL_TOKENS.accent,
  "task-progress": REEL_TOKENS.accent,
  steering: REEL_TOKENS.focus,
  agent: REEL_TOKENS.accent,
  hook: REEL_TOKENS.danger,
});

/** Eyebrow label per Scene kind, shown above the title. */
export const KIND_EYEBROW: Readonly<Record<SceneKind, string>> = Object.freeze({
  problem: "PROBLEM",
  code: "CODE",
  result: "RESULT",
  requirement: "REQUIREMENT",
  "task-progress": "TASKS",
  steering: "STEERING",
  agent: "AGENT",
  hook: "HOOK",
});

/** Fade-in opacity over the first 8 frames, clamped at 1 (Requirement 7.2). */
export function fadeIn(frame: number): number {
  return interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" });
}

/** Full-bleed Scene root on the flat reel background. */
export function sceneRootStyle(): CSSProperties {
  return {
    position: "absolute",
    inset: 0,
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    gap: 40,
    padding: `${REEL_PADDING * 3}px ${REEL_PADDING * 1.5}px ${CAPTION_RESERVE}px`,
    overflow: "hidden",
    color: REEL_TOKENS.text,
    fontFamily: REEL_TOKENS.fontUi,
    background: REEL_TOKENS.bg,
  };
}

/** Content wrapper that fades and lifts in with the frame. */
export function enterStyle(frame: number): CSSProperties {
  const opacity = fadeIn(frame);
  return {
    display: "flex",
    flexDirection: "column",
    gap: 40,
    opacity,
    transform: `translateY(${(1 - opacity) * 24}px)`,
  };
}

/** Pill-shaped kind label above the title. */
export function eyebrowStyle(accent: string): CSSProperties {
  return {
    alignSelf: "flex-start",
    margin: 0,
    padding: "10px 24px",
    borderRadius: REEL_TOKENS.radiusPill,
    border: `2px solid ${accent}`,
    color: accent,
    background: `${accent}1a`,
    fontSize: 28,
    fontWeight: 700,
    letterSpacing: "0.18em",
  };
}

/** Large Scene title with a kind-colored left rule. */
export function titleStyle(accent: string): CSSProperties {
  return {
    ...WRAP,
    margin: 0,
    paddingLeft: 28,
    borderLeft: `10px solid ${accent}`,
    fontSize: 76,
    fontWeight: 800,
    lineHeight: 1.12,
    letterSpacing: "-0.01em",
  };
}

/** Primary body text. */
export const BODY: CSSProperties = {
  ...WRAP,
  margin: 0,
  fontSize: 46,
  lineHeight: 1.4,
  color: REEL_TOKENS.text,
};

/** Secondary body text (summaries). */
export const MUTED_BODY: CSSProperties = { ...BODY, fontSize: 42, color: REEL_TOKENS.textMuted };

/** Raised card used for grouped fields. */
export const CARD: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 28,
  margin: 0,
  padding: 40,
  borderRadius: REEL_TOKENS.radiusLg,
  border: `2px solid ${REEL_TOKENS.border}`,
  background: REEL_TOKENS.surface,
};

/** Small uppercase label of a field row. */
export const FIELD_LABEL: CSSProperties = {
  margin: 0,
  fontSize: 26,
  fontWeight: 700,
  letterSpacing: "0.14em",
  color: REEL_TOKENS.textMuted,
};

/** Value of a field row. */
export const FIELD_VALUE: CSSProperties = { ...WRAP, margin: 0, fontSize: 40, lineHeight: 1.35 };

/** Inline or block monospace text (patterns, commands). */
export const MONO: CSSProperties = {
  ...WRAP,
  margin: 0,
  fontFamily: REEL_TOKENS.fontMono,
  fontSize: 34,
  lineHeight: 1.45,
  color: REEL_TOKENS.text,
  background: REEL_TOKENS.codeBg,
  border: `2px solid ${REEL_TOKENS.border}`,
  borderRadius: REEL_TOKENS.radiusMd,
  padding: "16px 22px",
};
