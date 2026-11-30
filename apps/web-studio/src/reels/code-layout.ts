// Tab-aware monospace grid layout for keyed Shiki tokens (design DD1, DD2).
// Pure and deterministic: no time, randomness, timers, or locale APIs.

import type { KeyedToken } from "@shikijs/magic-move/core";
import { TAB_WIDTH } from "./constants";

/** The token fields `layoutTokens` reads. `KeyedToken` from `@shikijs/magic-move/core` satisfies it. */
export type LayoutToken = Pick<KeyedToken, "key" | "content" | "color">;

/** One piece of a token placed on the `ch` / line grid. */
export interface PositionedSegment {
  /** Token key + "#" + segment index within that token. */
  key: string;
  /** Verbatim text, including a literal "\t" for tab segments (Requirement 8.8). */
  text: string;
  /** 0-based line. */
  line: number;
  /** 0-based visual column, with tabs expanded to TAB_WIDTH stops. */
  column: number;
  /** Width in visual columns. */
  width: number;
  color?: string;
}

/**
 * Lays tokens out on a monospace grid.
 *
 * - A "\n" advances the line and resets the column; it emits no segment.
 * - Each "\t" is its own segment with width `TAB_WIDTH - (column % TAB_WIDTH)`.
 * - Every other run of characters is one segment; each character counts as one column.
 */
export function layoutTokens(tokens: readonly LayoutToken[]): PositionedSegment[] {
  const segments: PositionedSegment[] = [];
  let line = 0;
  let column = 0;

  for (const token of tokens) {
    let index = 0;
    const push = (text: string, width: number): void => {
      const segment: PositionedSegment = { key: `${token.key}#${index}`, text, line, column, width };
      if (token.color !== undefined) segment.color = token.color;
      segments.push(segment);
      index += 1;
      column += width;
    };

    let run = "";
    const flushRun = (): void => {
      if (run.length > 0) {
        // Count code points so a surrogate pair is one column.
        push(run, Array.from(run).length);
        run = "";
      }
    };

    for (const char of token.content) {
      if (char === "\n") {
        flushRun();
        line += 1;
        column = 0;
      } else if (char === "\t") {
        flushRun();
        push("\t", TAB_WIDTH - (column % TAB_WIDTH));
      } else {
        run += char;
      }
    }
    flushRun();
  }

  return segments;
}
