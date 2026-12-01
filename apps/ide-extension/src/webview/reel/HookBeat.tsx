// Hook beat of a story short: what kind of work this was, the storyboard
// title in the persona accent, the narrator's name and the mood.
// Frame-driven only (reel-rendering.md); the backdrop comes from the composition.
import {
  enterStyle,
  eyebrowStyle,
  PERSONA_STYLES,
  REEL_TOKENS,
  sceneRootStyle,
  titleStyle,
} from "@kiro-shorts/reel-player";
import type { StoryCard } from "../../shared/story";
import type { Storyboard } from "../../shared/storyboard";
export interface BeatProps {
  frame: number;
  storyboard: Storyboard;
  card: StoryCard;
}
export function HookBeat({ frame, storyboard, card }: BeatProps) {
  const persona = PERSONA_STYLES[storyboard.persona];
  const label = card.kind === "workflow-run" ? "WORKFLOW RUN" : "KIRO SESSION";
  return (
    <div data-beat="hook" style={{ ...sceneRootStyle(), background: "transparent" }}>
      <div style={enterStyle(frame)}>
        <p style={eyebrowStyle(persona.accent)}>{label}</p>
        <h2
          style={{
            ...titleStyle(persona.accent),
            fontSize: 92,
            color: REEL_TOKENS.text,
            textShadow: `0 0 40px ${persona.glow}`,
          }}
        >
          {storyboard.title}
        </h2>
        <p
          style={{
            margin: 0,
            color: persona.accent,
            fontFamily: persona.fontFamily,
            fontStyle: persona.fontStyle,
            fontSize: 40,
            fontWeight: persona.fontWeight,
            letterSpacing: "0.08em",
          }}
        >
          {`Told by ${persona.label}`}
        </p>
        <p
          data-testid="story-mood"
          style={{
            alignSelf: "flex-start",
            margin: 0,
            padding: "8px 22px",
            borderRadius: REEL_TOKENS.radiusPill,
            background: persona.glow,
            color: REEL_TOKENS.text,
            fontSize: 28,
            fontWeight: 800,
            letterSpacing: "0.2em",
            textTransform: "uppercase",
          }}
        >
          {storyboard.mood}
        </p>
      </div>
    </div>
  );
}
