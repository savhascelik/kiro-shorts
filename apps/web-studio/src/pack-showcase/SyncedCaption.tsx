// Karaoke caption lit by real word times. Same look as the reel player's
// `KaraokeCaption`, which spreads words over the beat by their length; here
// the spans come from the neural voice's word timestamps. Follow-up: give
// `KaraokeCaption` an optional `spans` prop and delete this copy.
import type { Persona } from "@kiro-shorts/core-parser";
import { activeWord, fadeIn, personaStyle, REEL_PADDING, REEL_TOKENS, WRAP, type WordSpan } from "@kiro-shorts/reel-player";

export interface SyncedCaptionProps {
  spans: readonly WordSpan[];
  /** Local frame of the beat. */
  frame: number;
  persona: Persona;
}

const UPCOMING_OPACITY = 0.45;
const ACTIVE_SCALE = 1.06;

export function SyncedCaption({ spans, frame, persona }: SyncedCaptionProps) {
  const style = personaStyle(persona);
  const color = style?.accent ?? REEL_TOKENS.accent;
  const active = activeWord(spans, frame);
  return (
    <div
      data-testid="synced-caption"
      data-active-word={active}
      style={{ position: "absolute", left: REEL_PADDING, right: REEL_PADDING, bottom: REEL_PADDING * 2, opacity: fadeIn(frame) }}
    >
      {style === undefined ? null : (
        <p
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
