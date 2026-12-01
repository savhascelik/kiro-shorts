// Props shared by the SVG props of the animated shots, and the story
// numbers they show. Each prop is drawn with its base centre at (0, 0).
import type { PropCue, SceneFacts, Stat } from "@kiro-shorts/scene-script";
import type { Palette } from "../palette";
import { countUp } from "../motion";
import { formatCount } from "./stat-units";
export interface PropProps {
  /** Frame local to the prop cue (0 when it appears). */
  frame: number;
  palette: Palette;
  /** The story number named by the cue's `stat`, or null for props without one. */
  value: number | null;
  /** The stat's unit in the short's language, drawn under the number; null for props without a stat. */
  unit: string | null;
  /** The cue's own label, drawn in the pill under the prop; null for none. */
  label: string | null;
  /** The short's language: groups the digits of the number. */
  language: string;
  /** Seeds the prop's own variation. */
  seed: string;
}
/** The value of `stat` in `facts`. */
export function statValue(stat: Stat, facts: SceneFacts): number {
  switch (stat) {
    case "files":
      return facts.files;
    case "added":
      return facts.added;
    case "removed":
      return facts.removed;
    case "steps":
      return facts.steps;
    case "turns":
      return facts.turns;
    case "tests-passed":
      return facts.testsPassed;
    case "tests-failed":
      return facts.testsFailed;
  }
}
/** The label drawn in the pill under a prop: only the cue's own label, never the stat's unit. */
export function propLabel(cue: PropCue): string | null {
  return cue.label;
}
/** The number a stat prop shows at `frame`: counted up over `frames` frames and digit-grouped. */
export function shownCount(frame: number, value: number | null, language: string, frames = 20): string {
  return formatCount(countUp(frame, value ?? 0, frames), language);
}
/** Font size that fits `text` into `width` px of a bold number. */
export function numberSize(text: string, max: number, width: number): number {
  return Math.min(max, Math.floor(width / Math.max(1, text.length * 0.62)));
}
