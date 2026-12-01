// Karaoke caption: the narration line at the bottom of the canvas, lit word
// by word as it is spoken. Spoken words take the accent colour with a glow,
// the current word is scaled up, upcoming words stay dim. Persona font and
// name tag follow `Caption.tsx`. Frame-driven only.
import { useMemo } from "react";
import type { Persona } from "@kiro-shorts/core-parser";
import { REEL_TOKENS } from "./tokens";
import { REEL_PADDING } from "./constants";
import { personaStyle } from "./persona-styles";
import { fadeIn, WRAP } from "./scene-styles";
import { activeWord, wordSpans } from "./caption-timing";

export interface KaraokeCaptionProps {
  /** Redacted narration text. */
  text: string;
  /** Local frame inside the caption's Sequence. */
  frame: number;
  /** Length of the caption's Sequence, in frames. */
  durationInFrames: number;
  /** Narrator Persona, for the font and the name tag. */
  persona?: Persona | undefined;
  /** Highlight colour; defaults to the persona accent, then the reel accent. */
  accent?: string | undefined;
}

/** Opacity of words that are not spoken yet. */
const UPCOMING_OPACITY = 0.45;
/** Scale of the word being spoken. */
const ACTIVE_SCALE = 1.06;

/** Narration caption that highlights each word as the frame reaches it. */
export function KaraokeCaption({ text, frame, durationInFrames, persona, accent }: KaraokeCaptionProps) {
  const style = personaStyle(persona);
  const color = accent ?? style?.accent ?? REEL_TOKENS.accent;
  const spans = useMemo(() => wordSpans(text, durationInFrames), [text, durationInFrames]);
  const active = activeWord(spans, frame);
  return (
    <div
      data-testid="karaoke-caption"
      data-active-word={active}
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
            color,
            fontFamily: REEL_TOKENS.fontUi,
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
          borderRadius: REEL_TOKENS.radiusLg,
          border: `2px solid ${REEL_TOKENS.border}`,
          borderLeft: `8px solid ${color}`,
          background: `${REEL_TOKENS.surfaceRaised}eb`,
          color: REEL_TOKENS.text,
          fontFamily: style?.fontFamily ?? REEL_TOKENS.fontUi,
          fontStyle: style?.fontStyle ?? "normal",
          fontSize: 44,
          fontWeight: style?.fontWeight ?? 700,
          letterSpacing: style?.letterSpacing ?? "normal",
          textTransform: style?.textTransform ?? "none",
          lineHeight: 1.4,
          boxShadow: `0 12px 40px rgba(0, 0, 0, 0.45), 0 0 48px ${color}33`,
        }}
      >
        {spans.map((span, index) => {
          const spoken = index <= active;
          return (
            <span key={index}>
              {index > 0 ? " " : null}
              <span
                data-word-state={index === active ? "active" : spoken ? "spoken" : "upcoming"}
                style={{
                  display: "inline-block",
                  color: spoken ? color : REEL_TOKENS.text,
                  opacity: spoken ? 1 : UPCOMING_OPACITY,
                  transform: index === active ? `scale(${ACTIVE_SCALE})` : "none",
                  textShadow: spoken ? `0 0 18px ${color}99` : "none",
                }}
              >
                {span.word}
              </span>
            </span>
          );
        })}
      </p>
    </div>
  );
}
