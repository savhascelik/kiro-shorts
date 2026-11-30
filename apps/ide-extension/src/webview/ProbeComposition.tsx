// 1080x1920 probe composition: the two probe snippet steps morph into each
// other. Every position and opacity is a pure function of useCurrentFrame();
// no timers, no wall-clock time, no randomness.
import type { CSSProperties } from "react";
import { interpolate, useCurrentFrame } from "remotion";
import type { ProbeToken, ProbeTokens } from "./probe-tokens";
export const PROBE_WIDTH = 1080;
export const PROBE_HEIGHT = 1920;
export const PROBE_FPS = 30;
export const PROBE_DURATION = 90;
const FONT_SIZE = 40;
const CHAR_WIDTH = FONT_SIZE * 0.6;
const LINE_HEIGHT = 60;
const ORIGIN_X = 60;
const ORIGIN_Y = 760;
const MOVE_START = 20;
const MOVE_END = 60;
export interface ProbeCompositionProps extends Record<string, unknown> {
  tokens: ProbeTokens | null;
}
interface Placed {
  token: ProbeToken;
  x: number;
  y: number;
  opacity: number;
}
function at(token: ProbeToken): { x: number; y: number } {
  return { x: ORIGIN_X + token.column * CHAR_WIDTH, y: ORIGIN_Y + token.line * LINE_HEIGHT };
}
/** Positions of every token at `progress` (0 = before step, 1 = after step). */
function place(tokens: ProbeTokens, progress: number): Placed[] {
  const targets = new Map(tokens.to.map((token) => [token.key, token]));
  const sources = new Set(tokens.from.map((token) => token.key));
  const placed: Placed[] = [];
  for (const token of tokens.from) {
    const start = at(token);
    const target = targets.get(token.key);
    if (target === undefined) {
      placed.push({ token, ...start, opacity: 1 - progress });
      continue;
    }
    const end = at(target);
    placed.push({
      token: target,
      x: start.x + (end.x - start.x) * progress,
      y: start.y + (end.y - start.y) * progress,
      opacity: 1,
    });
  }
  for (const token of tokens.to) {
    if (!sources.has(token.key)) placed.push({ token, ...at(token), opacity: progress });
  }
  return placed;
}
const CODE_STYLE: CSSProperties = {
  position: "absolute",
  whiteSpace: "pre",
  fontFamily: "Consolas, 'Courier New', monospace",
  fontSize: FONT_SIZE,
  lineHeight: `${LINE_HEIGHT}px`,
};
export function ProbeComposition({ tokens }: ProbeCompositionProps) {
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [MOVE_START, MOVE_END], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const bg = tokens?.bg ?? "#0d1117";
  const fg = tokens?.fg ?? "#e6edf3";
  return (
    <div style={{ position: "absolute", inset: 0, background: bg, color: fg, overflow: "hidden" }}>
      <div style={{ position: "absolute", top: 160, left: ORIGIN_X, fontSize: 56, fontFamily: "sans-serif" }}>
        Kiro Shorts reel-stack probe
      </div>
      {tokens === null ? (
        <div style={{ ...CODE_STYLE, left: ORIGIN_X, top: ORIGIN_Y }}>Loading highlighter</div>
      ) : (
        place(tokens, progress).map(({ token, x, y, opacity }) => (
          <span key={token.key} style={{ ...CODE_STYLE, left: x, top: y, opacity, color: token.color ?? fg }}>
            {token.content}
          </span>
        ))
      )}
    </div>
  );
}
