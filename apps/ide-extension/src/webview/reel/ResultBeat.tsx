// Result beat of a story short: the result stat in large type and a test
// badge (passed in the persona accent, failed in the danger colour).
// Frame-driven only (reel-rendering.md).
import { interpolate, PERSONA_STYLES, REEL_TOKENS, sceneRootStyle, enterStyle, eyebrowStyle } from "@kiro-shorts/reel-player";
import type { StoryCard } from "../../shared/story";
import type { BeatProps } from "./HookBeat";
import { lineCounts } from "./WorkBeat";
function testBadge(card: StoryCard, accent: string): { text: string; color: string } {
  const { passed, failed } = card.testRuns;
  if (failed > 0) return { text: `${failed} TEST RUN${failed === 1 ? "" : "S"} FAILED`, color: REEL_TOKENS.danger };
  if (passed > 0) return { text: "TESTS PASSED", color: accent };
  return { text: "NO TESTS RUN", color: REEL_TOKENS.textMuted };
}
export function ResultBeat({ frame, storyboard, card }: BeatProps) {
  const persona = PERSONA_STYLES[storyboard.persona];
  const counts = lineCounts(card);
  const files = card.totals?.files ?? card.files.length;
  const badge = testBadge(card, persona.accent);
  const pop = interpolate(frame, [0, 10, 18], [0.9, 1.04, 1], { extrapolateRight: "clamp" });
  return (
    <div data-beat="result" style={{ ...sceneRootStyle(), background: "transparent", alignItems: "center" }}>
      <div style={{ ...enterStyle(frame), alignItems: "center", textAlign: "center" }}>
        <p style={eyebrowStyle(persona.accent)}>THE RESULT</p>
        <p
          data-testid="result-stat"
          style={{
            margin: 0,
            fontSize: 150,
            fontWeight: 900,
            lineHeight: 1,
            color: persona.accent,
            textShadow: `0 0 60px ${persona.glow}`,
            transform: `scale(${pop})`,
          }}
        >
          {`${files} file${files === 1 ? "" : "s"}`}
        </p>
        <p style={{ margin: 0, fontSize: 52, fontWeight: 700, color: REEL_TOKENS.text }}>
          {`+${counts.added} \u2212${counts.removed} lines`}
        </p>
        <p
          data-testid="test-badge"
          style={{
            margin: 0,
            padding: "14px 32px",
            borderRadius: REEL_TOKENS.radiusPill,
            border: `3px solid ${badge.color}`,
            color: badge.color,
            fontSize: 34,
            fontWeight: 800,
            letterSpacing: "0.16em",
          }}
        >
          {badge.text}
        </p>
      </div>
    </div>
  );
}
