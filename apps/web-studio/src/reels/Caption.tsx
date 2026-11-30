// Bottom-anchored narration caption (Requirement 7.10). `SceneView` renders
// it for any Scene with a `narration` string.
import { THEME } from "../theme/tokens";
import { REEL_PADDING } from "./constants";
import { fadeIn, WRAP } from "./scene-styles";

export interface CaptionProps {
  /** Redacted narration text. */
  text: string;
  /** Local frame inside the Scene, for the fade-in. */
  frame: number;
}

/** Narration caption over the bottom of the Scene. */
export function Caption({ text, frame }: CaptionProps) {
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
      <p
        style={{
          ...WRAP,
          margin: 0,
          padding: "28px 36px",
          borderRadius: THEME.radiusLg,
          border: `2px solid ${THEME.border}`,
          borderLeft: `8px solid ${THEME.accent}`,
          background: `${THEME.surfaceRaised}eb`,
          color: THEME.text,
          fontFamily: THEME.fontUi,
          fontSize: 40,
          fontWeight: 600,
          lineHeight: 1.35,
          boxShadow: "0 12px 40px rgba(0, 0, 0, 0.45)",
        }}
      >
        {text}
      </p>
    </div>
  );
}
