// Motion helpers of the animated shots: easing, springs, bobbing and
// blinking. Every helper is a pure function of the frame (and a seed), so a
// shot looks the same every time the same frame is drawn.
import { hashString } from "./rng";
/** Frames an eye stays shut during one blink. */
export const BLINK_FRAMES = 6;
/** `value` limited to [min, max] (default [0, 1]). */
export function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}
/** Progress in [0, 1] of `frame` through `length` frames starting at `start`. */
export function progress(frame: number, start: number, length: number): number {
  return clamp((frame - start) / Math.max(1, length));
}
/** `value` modulo `n`, never negative. */
export function wrap(value: number, n: number): number {
  return ((value % n) + n) % n;
}
export function easeOutCubic(t: number): number {
  return 1 - (1 - clamp(t)) ** 3;
}
/** Ease out with a small overshoot past 1 before settling. */
export function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = clamp(t) - 1;
  return 1 + c3 * x ** 3 + c1 * x ** 2;
}
export function easeInOut(t: number): number {
  const x = clamp(t);
  return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
}
/** A damped spring from 0 (at `from` and before) to 1: overshoots, then settles in about 25 frames. */
export function spring(frame: number, from: number): number {
  const t = frame - from;
  if (t <= 0) return 0;
  return 1 - Math.exp(-t * 0.18) * Math.cos(t * 0.45);
}
/** A sine offset of amplitude `amp` with a period of `period` frames; `phase` in periods. */
export function bob(frame: number, period: number, amp: number, phase = 0): number {
  return Math.sin((frame / Math.max(1, period) + phase) * 2 * Math.PI) * amp;
}
/** Eye openness in [0, 1]: shut for BLINK_FRAMES once every 70 to 110 frames, phased by `seed`. */
export function blink(frame: number, seed: string): number {
  const h = hashString(seed);
  const period = 70 + (h % 41);
  const t = wrap(Math.round(frame) + ((h >>> 8) % period), period);
  if (t >= BLINK_FRAMES) return 1;
  const half = BLINK_FRAMES / 2;
  return Math.max(0.08, Math.abs(t - half) / half);
}
/** Mouth openness in [0, 1] of a talking face. */
export function talkCycle(frame: number): number {
  return Math.abs(Math.sin(frame * 0.55)) * (0.6 + 0.4 * Math.abs(Math.sin(frame * 0.21)));
}
/** `target` counted up from 0 over `frames` frames (an integer). */
export function countUp(frame: number, target: number, frames = 20): number {
  return Math.round(target * easeOutCubic(frame / frames));
}
/** `n` as a fixed-point string for SVG and CSS attributes (no locale formatting). */
export function num(n: number, digits = 2): string {
  const fixed = n.toFixed(digits);
  return fixed === `-${(0).toFixed(digits)}` ? (0).toFixed(digits) : fixed;
}
