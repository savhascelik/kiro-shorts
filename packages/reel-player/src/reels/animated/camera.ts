// Camera of an animated shot: a CSS transform for each CAMERA_MOVES value,
// eased over the cue and held before and after it. Moves that would show
// the canvas edge zoom in a little first. `shake` jitters with a seeded
// offset per frame, so the same frame always shakes the same way.
import type { CameraCue } from "@kiro-shorts/scene-script";
import { clamp, easeInOut, num } from "./motion";
import { hashString, mulberry32 } from "./rng";
/** Zoom of pans and tilts so the set never shows its edge. */
export const CAMERA_OVERSCAN = 1.08;
/** Zoom range of push-in and pull-out. */
export const CAMERA_ZOOM = 0.12;
/** Travel of pans and tilts, in composition px from the centre. */
export const CAMERA_TRAVEL = 50;
/** Largest shake offset, in composition px. */
export const SHAKE_AMPLITUDE = 18;
function transform(x: number, y: number, scale: number, rotate = 0): string {
  return `translate(${num(x)}px, ${num(y)}px) scale(${num(scale, 4)}) rotate(${num(rotate)}deg)`;
}
/** Frames the cue really lasts inside a beat of `beatFrames` frames (at least 1). */
export function cueLength(from: number, durationInFrames: number, beatFrames: number): number {
  return Math.max(1, Math.min(durationInFrames, beatFrames - from));
}
/**
 * CSS transform of the camera at `localFrame` (frames from the start of the
 * beat). The cue is clamped to the beat; `seed` drives the shake.
 */
export function cameraTransform(cue: CameraCue, localFrame: number, beatFrames: number, seed = "camera"): string {
  const length = cueLength(cue.from, cue.durationInFrames, beatFrames);
  const linear = clamp((localFrame - cue.from) / length);
  const t = easeInOut(linear);
  switch (cue.move) {
    case "static":
      return transform(0, 0, 1);
    case "push-in":
      return transform(0, 0, 1 + CAMERA_ZOOM * t);
    case "pull-out":
      return transform(0, 0, 1 + CAMERA_ZOOM * (1 - t));
    case "pan-left":
      return transform(-CAMERA_TRAVEL + 2 * CAMERA_TRAVEL * t, 0, CAMERA_OVERSCAN);
    case "pan-right":
      return transform(CAMERA_TRAVEL - 2 * CAMERA_TRAVEL * t, 0, CAMERA_OVERSCAN);
    case "tilt-up":
      return transform(0, -CAMERA_TRAVEL + 2 * CAMERA_TRAVEL * t, CAMERA_OVERSCAN);
    case "shake": {
      const active = localFrame >= cue.from && localFrame < cue.from + length;
      if (!active) return transform(0, 0, 1.04);
      const next = mulberry32(hashString(`${seed}#${Math.round(localFrame)}`));
      const amp = SHAKE_AMPLITUDE * (1 - linear * 0.7);
      return transform((next() * 2 - 1) * amp, (next() * 2 - 1) * amp, 1.04, (next() * 2 - 1) * 0.8);
    }
  }
}
