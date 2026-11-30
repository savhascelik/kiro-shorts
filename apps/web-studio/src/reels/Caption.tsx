// Bottom-anchored narration caption (Requirement 7.10). `SceneView` renders
// it for any Scene with a `narration` string. A narrated Reel's Persona sets
// the accent, font, and a name tag (narrator-voice Requirement 8.5).
import type { Persona } from "@kiro-shorts/core-parser";
import { THEME } from "../theme/tokens";
import { REEL_PADDING } from "./constants";
import { personaStyle } from "./persona-styles";
import { fadeIn, WRAP } from "./scene-styles";

export interface CaptionProps {
  /** Redacted narration text. */
  text: string;
  /** Local frame inside the Scene, for the fade-in. */
  frame: number;
  /** Narrator Persona of the Reel, if narrated. */
  persona?: Persona | undefined;
}

/** Narration caption over the bottom of the Scene. */
export function Caption({ text, frame, persona }: CaptionProps) {
  const style = personaStyle(persona);
  const accent = style?.accent ?? THEME.accent;
  return (
    <div
      data-testid="scene-caption"
      style={{
        position: "absolute",
        left: REEL_PADDING,
        right: REEL_PADDING,
        bottom: REEL_PADDING * 2,
        opacity: fadeIn(frame),
      }}
    >
      {style === undefined ? null : (
        <p
          data-testid="caption-persona"
          style={{
            margin: "0 0 14px 8px",
            color: accent,
            fontFamily: THEME.fontUi,
            fontSize: 28,
            fontWeight: 800,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
          }}
        >
          {style.label}
        </p>
      )}
      <p
        style={{
          ...WRAP,
          margin: 0,
          padding: "28px 36px",
          borderRadius: THEME.radiusLg,
          border: `2px solid ${THEME.border}`,
          borderLeft: `8px solid ${accent}`,
          background: `${THEME.surfaceRaised}eb`,
          color: THEME.text,
          fontFamily: style?.fontFamily ?? THEME.fontUi,
          fontStyle: style?.fontStyle ?? "normal",
          fontSize: 40,
          fontWeight: style?.fontWeight ?? 600,
          letterSpacing: style?.letterSpacing ?? "normal",
          textTransform: style?.textTransform ?? "none",
          lineHeight: 1.35,
          textShadow: style === undefined ? "none" : `0 0 18px ${accent}55`,
          boxShadow:
            style === undefined
              ? "0 12px 40px rgba(0, 0, 0, 0.45)"
              : `0 12px 40px rgba(0, 0, 0, 0.45), 0 0 48px ${accent}33`,
        }}
      >
        {text}
      </p>
    </div>
  );
}
