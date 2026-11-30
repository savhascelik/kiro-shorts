// Frame-driven Magic Move state (design DD1, Requirement 8.1, 8.2).
// Pure and deterministic: every value comes from the frame and the input segments.

import type { PositionedSegment } from "./code-layout";

/** Render state of one segment at a given progress. */
export interface SegmentFrameState {
  key: string;
  text: string;
  line: number;
  column: number;
  width: number;
  opacity: number;
  color?: string;
}

function clamp01(value: number): number {
  if (!(value > 0)) return 0;
  return value > 1 ? 1 : value;
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/**
 * Transition progress in [0, 1] for a Scene-local frame.
 *
 * The transition occupies the middle third: start = floor(D/3), end = floor(2D/3).
 * When end > start, progress rises linearly from 0 at `start` to 1 at `end`, clamped.
 * Otherwise (very short scenes, D < 3 with end === start) it steps: 1 from `start` on, else 0.
 */
export function transitionProgress(frame: number, durationInFrames: number): number {
  const start = Math.floor(durationInFrames / 3);
  const end = Math.floor((2 * durationInFrames) / 3);
  if (end > start) return clamp01((frame - start) / (end - start));
  return frame >= start ? 1 : 0;
}

function withColor(state: SegmentFrameState, color: string | undefined): SegmentFrameState {
  if (color !== undefined) state.color = color;
  return state;
}

/**
 * Per-segment state between the `from` and `to` layouts.
 *
 * - Matched keys: line, column, and width lerp from → to; opacity 1; color and text from `to`.
 * - Leave-only (`from` only): opacity = 1 - clamp(progress / 0.5).
 * - Enter-only (`to` only): opacity = clamp((progress - 0.5) / 0.5).
 *
 * Output order: `to` order, then leave-only segments in `from` order.
 */
export function tokenFrameStates(
  from: readonly PositionedSegment[],
  to: readonly PositionedSegment[],
  progress: number,
): SegmentFrameState[] {
  const p = clamp01(progress);
  const fromByKey = new Map<string, PositionedSegment>();
  for (const segment of from) {
    if (!fromByKey.has(segment.key)) fromByKey.set(segment.key, segment);
  }
  const toKeys = new Set<string>();
  const states: SegmentFrameState[] = [];

  for (const target of to) {
    toKeys.add(target.key);
    const source = fromByKey.get(target.key);
    if (source !== undefined) {
      states.push(
        withColor(
          {
            key: target.key,
            text: target.text,
            line: lerp(source.line, target.line, p),
            column: lerp(source.column, target.column, p),
            width: lerp(source.width, target.width, p),
            opacity: 1,
          },
          target.color,
        ),
      );
    } else {
      states.push(
        withColor(
          {
            key: target.key,
            text: target.text,
            line: target.line,
            column: target.column,
            width: target.width,
            opacity: clamp01((p - 0.5) / 0.5),
          },
          target.color,
        ),
      );
    }
  }

  const leaveOpacity = 1 - clamp01(p / 0.5);
  for (const source of from) {
    if (toKeys.has(source.key)) continue;
    states.push(
      withColor(
        {
          key: source.key,
          text: source.text,
          line: source.line,
          column: source.column,
          width: source.width,
          opacity: leaveOpacity,
        },
        source.color,
      ),
    );
  }

  return states;
}
