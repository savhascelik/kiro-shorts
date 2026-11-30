// Line-number gutter of a code Scene (Requirement 8.3). Crossfades from the
// `before` numbers (`before.startLine + i`) to the `after` numbers
// (`after.startLine + i`) with the transition progress. Frame-driven only.
import { THEME } from "../theme/tokens";
import { CODE_LINE_HEIGHT } from "./constants";
import type { PositionedLine } from "./prepare-code";

export interface CodeGutterProps {
  before: readonly PositionedLine[];
  after: readonly PositionedLine[];
  /** Transition progress in [0, 1]: 0 shows `before`, 1 shows `after`. */
  progress: number;
  /** Gutter width in `ch` (digits of the widest line number). */
  columns: number;
}

/** Digits of the widest gutter number across both steps, at least 2. */
export function gutterColumns(
  before: readonly PositionedLine[],
  after: readonly PositionedLine[],
): number {
  let widest = 2;
  for (const line of [...before, ...after]) {
    widest = Math.max(widest, String(line.number).length);
  }
  return widest;
}

interface GutterLayerProps {
  side: "before" | "after";
  lines: readonly PositionedLine[];
  opacity: number;
}

function GutterLayer({ side, lines, opacity }: GutterLayerProps) {
  // Fully transparent layers are skipped so the DOM matches what is visible.
  if (!(opacity > 0)) return null;
  return (
    <>
      {lines.map((line) => (
        <span
          key={`${side}-${line.line}`}
          data-gutter-side={side}
          style={{
            position: "absolute",
            right: 0,
            top: `${line.line * CODE_LINE_HEIGHT}em`,
            opacity,
          }}
        >
          {line.number}
        </span>
      ))}
    </>
  );
}

/** Muted, right-aligned line numbers beside the code area. */
export function CodeGutter({ before, after, progress, columns }: CodeGutterProps) {
  const p = Math.min(1, Math.max(0, progress));
  return (
    <div
      aria-hidden="true"
      data-testid="code-gutter"
      style={{
        position: "relative",
        flex: "none",
        width: `${columns}ch`,
        marginRight: "1ch",
        alignSelf: "stretch",
        color: THEME.textMuted,
        opacity: 0.8,
        userSelect: "none",
      }}
    >
      <GutterLayer side="before" lines={before} opacity={1 - p} />
      <GutterLayer side="after" lines={after} opacity={p} />
    </div>
  );
}
