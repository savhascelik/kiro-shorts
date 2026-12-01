// Text over an animated shot: the story title, big, on the hook shot, and
// the shot's headline as a tilted banner. Both spring in with the frame and
// stay still while the camera moves under them.
import type { Persona } from "@kiro-shorts/core-parser";
import { REEL_PADDING } from "../constants";
import { PERSONA_STYLES } from "../persona-styles";
import { WRAP } from "../scene-styles";
import { REEL_TOKENS } from "../tokens";
import { bob, clamp, num, spring } from "./motion";
export interface ShotTitleProps {
  title: string | null;
  headline: string | null;
  /** Frame local to the beat. */
  frame: number;
  narrator: Persona;
  /** Top of the text block on the canvas, in px. */
  top: number;
}
export function ShotTitle({ title, headline, frame, narrator, top }: ShotTitleProps) {
  if (title === null && headline === null) return null;
  const style = PERSONA_STYLES[narrator];
  const titleIn = spring(frame, 2);
  const headlineIn = spring(frame, title === null ? 4 : 12);
  return (
    <div
      style={{
        position: "absolute",
        left: REEL_PADDING * 1.5,
        right: REEL_PADDING * 1.5,
        top,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 28,
        textAlign: "center",
        pointerEvents: "none",
      }}
    >
      {title === null ? null : (
        <h2
          data-testid="shot-title"
          style={{
            ...WRAP,
            margin: 0,
            color: REEL_TOKENS.text,
            fontFamily: style.fontFamily,
            fontStyle: style.fontStyle,
            fontWeight: 900,
            fontSize: 88,
            lineHeight: 1.1,
            letterSpacing: style.letterSpacing,
            textShadow: `0 0 40px ${style.glow}, 0 0 12px ${style.accent}, 0 8px 0 rgba(0, 0, 0, 0.55)`,
            opacity: num(clamp(titleIn), 3),
            transform: `translateY(${num((1 - titleIn) * -40)}px) scale(${num(0.8 + 0.2 * titleIn, 4)})`,
          }}
        >
          {title}
        </h2>
      )}
      {headline === null ? null : (
        <p
          data-testid="shot-headline"
          style={{
            ...WRAP,
            margin: 0,
            padding: "14px 34px",
            borderRadius: REEL_TOKENS.radiusLg,
            background: style.accent,
            color: "#0b0f14",
            fontFamily: style.fontFamily,
            fontStyle: style.fontStyle,
            fontWeight: 900,
            fontSize: 56,
            textTransform: "uppercase",
            letterSpacing: "0.04em",
            boxShadow: `0 0 50px ${style.glow}, 0 10px 0 rgba(0, 0, 0, 0.45)`,
            opacity: num(clamp(headlineIn), 3),
            transform: `rotate(${num(-3 + bob(frame, 70, 1.2))}deg) scale(${num(Math.max(0, headlineIn), 4)})`,
          }}
        >
          {headline}
        </p>
      )}
    </div>
  );
}
