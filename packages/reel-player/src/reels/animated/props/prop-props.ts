// Props shared by the SVG props of the animated shots, and the story
// numbers they show. Each prop is drawn with its base centre at (0, 0).
import type { PropCue, SceneFacts, Stat } from "@kiro-shorts/scene-script";
import type { Palette } from "../palette";
export interface PropProps {
  /** Frame local to the prop cue (0 when it appears). */
  frame: number;
  palette: Palette;
  /** The story number named by the cue's `stat`, or null for props without one. */
  value: number | null;
  /** Text under the prop: the cue's label, else the stat's name, else none. */
  label: string | null;
  /** Seeds the prop's own variation. */
  seed: string;
}
/** Name of each stat under its number (English, like the stat names in the scene language). */
export const STAT_LABELS: Readonly<Record<Stat, string>> = {
  files: "files",
  added: "lines added",
  removed: "lines removed",
  steps: "steps",
  turns: "prompts",
  "tests-passed": "tests passed",
  "tests-failed": "tests failed",
};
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
/** The label drawn under a prop. */
export function propLabel(cue: PropCue): string | null {
  return cue.label ?? (cue.stat === null ? null : STAT_LABELS[cue.stat]);
}
/** Font size that fits `text` into `width` px of a bold number. */
export function numberSize(text: string, max: number, width: number): number {
  return Math.min(max, Math.floor(width / Math.max(1, text.length * 0.62)));
}
