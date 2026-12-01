// Work beat of a story short: the changed files with their line counts, the
// steps or prompts behind them, and the test runs. Frame-driven only.
import {
  CARD,
  enterStyle,
  eyebrowStyle,
  FIELD_LABEL,
  MUTED_BODY,
  PERSONA_STYLES,
  REEL_TOKENS,
  sceneRootStyle,
  WRAP,
} from "@kiro-shorts/reel-player";
import type { StoryCard } from "../../shared/story";
import type { BeatProps } from "./HookBeat";
/** Most files the beat lists before "+N more". */
export const WORK_MAX_FILES = 5;
const plural = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? "" : "s"}`;
/** "+added −removed" of the story (the card totals, else the listed files). */
export function lineCounts(card: StoryCard): { added: number; removed: number } {
  if (card.totals !== null) return { added: card.totals.added, removed: card.totals.removed };
  return card.files.reduce(
    (sum, file) => ({ added: sum.added + file.added, removed: sum.removed + file.removed }),
    { added: 0, removed: 0 },
  );
}
function effortLine(card: StoryCard): string {
  return card.kind === "workflow-run" ? plural(card.steps, "workflow step") : plural(card.turns, "prompt");
}
function testLine(card: StoryCard): string {
  const { passed, failed } = card.testRuns;
  if (passed + failed === 0) return "No test runs";
  return `${plural(passed, "test run")} passed, ${failed} failed`;
}
export function WorkBeat({ frame, storyboard, card }: BeatProps) {
  const accent = PERSONA_STYLES[storyboard.persona].accent;
  const shown = card.files.slice(0, WORK_MAX_FILES);
  const fileCount = card.totals?.files ?? card.files.length;
  const more = fileCount - shown.length;
  const counts = lineCounts(card);
  return (
    <div data-beat="work" style={{ ...sceneRootStyle(), background: "transparent" }}>
      <div style={enterStyle(frame)}>
        <p style={eyebrowStyle(accent)}>THE WORK</p>
        <p style={{ ...WRAP, margin: 0, fontSize: 64, fontWeight: 800, color: REEL_TOKENS.text }}>
          <span style={{ color: accent }}>{`+${counts.added}`}</span>
          {"  "}
          <span style={{ color: REEL_TOKENS.danger }}>{`\u2212${counts.removed}`}</span>
          <span style={{ fontSize: 40, color: REEL_TOKENS.textMuted }}>{`  in ${plural(fileCount, "file")}`}</span>
        </p>
        <div style={{ ...CARD, background: `${REEL_TOKENS.surface}cc`, borderColor: `${accent}66` }}>
          {shown.map((file) => (
            <p
              key={`${file.status}:${file.path}`}
              data-testid="work-file"
              style={{ ...WRAP, margin: 0, display: "flex", gap: 20, fontFamily: REEL_TOKENS.fontMono, fontSize: 32 }}
            >
              <span style={{ color: accent, flex: "none" }}>{file.status}</span>
              <span style={{ minWidth: 0, flex: "1 1 auto" }}>{file.path}</span>
              <span style={{ color: REEL_TOKENS.textMuted, flex: "none" }}>{`+${file.added} \u2212${file.removed}`}</span>
            </p>
          ))}
          {more > 0 ? <p style={{ ...MUTED_BODY, fontSize: 32 }}>{`+${more} more`}</p> : null}
        </div>
        <p style={{ ...FIELD_LABEL, fontSize: 32 }}>{`${effortLine(card)} \u00b7 ${testLine(card)}`}</p>
      </div>
    </div>
  );
}
