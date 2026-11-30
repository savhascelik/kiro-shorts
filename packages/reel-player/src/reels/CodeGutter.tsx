// Line-number gutter of a code Scene (Requirement 8.3). Crossfades from the
// `before` numbers (`before.startLine + i`) to the `after` numbers
// (`after.startLine + i`) with the transition progress. Frame-driven only.
// Inside a CodeLineClickContext provider, and with a Scene path, the `after`
// numbers open that line through the provided handler.
import { useContext } from "react";
import { REEL_TOKENS } from "./tokens";
import { CODE_LINE_HEIGHT } from "./constants";
import { CodeLineClickContext } from "./code-line-context";
import type { CodeLineClickHandler } from "./code-line-context";
import type { PositionedLine } from "./prepare-code";

export interface CodeGutterProps {
  before: readonly PositionedLine[];
  after: readonly PositionedLine[];
  /** Transition progress in [0, 1]: 0 shows `before`, 1 shows `after`. */
  progress: number;
  /** Gutter width in `ch` (digits of the widest line number). */
  columns: number;
  /** Repository-relative path of the Scene, used by clickable numbers. */
  path?: string | undefined;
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
  /** Set only for the `after` layer when a handler and a path exist. */
  onLine?: ((line: number) => void) | undefined;
}

function GutterLayer({ side, lines, opacity, onLine }: GutterLayerProps) {
  // Fully transparent layers are skipped so the DOM matches what is visible.
  if (!(opacity > 0)) return null;
  return (
    <>
      {lines.map((line) => (
        <span
          key={`${side}-${line.line}`}
          data-gutter-side={side}
          onClick={
            onLine === undefined
              ? undefined
              : (event) => {
                  // Keeps a Player's click-to-play from toggling too.
                  event.stopPropagation();
                  onLine(line.number);
                }
          }
          title={onLine === undefined ? undefined : `Open line ${line.number}`}
          style={{
            position: "absolute",
            right: 0,
            top: `${line.line * CODE_LINE_HEIGHT}em`,
            opacity,
            cursor: onLine === undefined ? undefined : "pointer",
          }}
        >
          {line.number}
        </span>
      ))}
    </>
  );
}

function lineOpener(
  handler: CodeLineClickHandler | null,
  path: string | undefined,
): ((line: number) => void) | undefined {
  if (handler === null || path === undefined) return undefined;
  return (line) => handler(path, line);
}

/** Muted, right-aligned line numbers beside the code area. */
export function CodeGutter({ before, after, progress, columns, path }: CodeGutterProps) {
  const p = Math.min(1, Math.max(0, progress));
  const onLine = lineOpener(useContext(CodeLineClickContext), path);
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
        color: REEL_TOKENS.textMuted,
        opacity: 0.8,
        userSelect: "none",
      }}
    >
      <GutterLayer side="before" lines={before} opacity={1 - p} />
      <GutterLayer side="after" lines={after} opacity={p} onLine={onLine} />
    </div>
  );
}
