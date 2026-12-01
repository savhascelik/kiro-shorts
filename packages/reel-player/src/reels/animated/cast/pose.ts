// Body poses of the cast, one per ACTIONS value, as pure functions of the
// frame local to the cast cue. Arms are measured as a raise in degrees from
// hanging down (0) through straight out (90) to straight up (180).
import type { Action } from "@kiro-shorts/scene-script";
import { bob, clamp, easeOutBack, wrap } from "../motion";
export interface Pose {
  /** Vertical body offset in px (negative is up). */
  lift: number;
  /** Lean of the body around the hips, in degrees (positive leans forward). */
  lean: number;
  /** Vertical scale of the body; the width scales by its inverse (squash and stretch). */
  squash: number;
  /** Raise of the back arm and the front arm, in degrees. */
  armBack: number;
  armFront: number;
  /** Tilt of the head, in degrees. */
  head: number;
}
/** True for actions during which the mouth moves with the narration. */
export function isTalking(action: Action): boolean {
  return action === "talk" || action === "point" || action === "shrug" || action === "float" || action === "wave";
}
function breathe(frame: number): number {
  return 1 + bob(frame, 60, 0.014);
}
/** The pose of `action` at `frame` frames into the cue. */
export function poseFor(action: Action, frame: number): Pose {
  const rest: Pose = { lift: 0, lean: 0, squash: breathe(frame), armBack: 12, armFront: 12, head: bob(frame, 90, 2) };
  switch (action) {
    case "idle":
      return rest;
    case "talk":
      return { ...rest, lean: bob(frame, 80, 2), armBack: 16, armFront: 38 + bob(frame, 24, 18), head: bob(frame, 40, 4) };
    case "point": {
      const reach = easeOutBack(clamp(frame / 12));
      return { ...rest, lean: 4 * reach, armBack: 16, armFront: 12 + 80 * reach + bob(frame, 30, 3), head: 4 * reach };
    }
    case "cheer": {
      const hop = Math.sin((wrap(frame, 24) / 24) * Math.PI);
      return { lift: -hop * 60, lean: 0, squash: 0.9 + 0.2 * hop, armBack: 150 + bob(frame, 12, 12), armFront: 150 + bob(frame, 12, 12, 0.5), head: bob(frame, 24, 5) };
    }
    case "shrug": {
      const up = Math.max(0, Math.sin((frame / 40) * 2 * Math.PI));
      return { lift: -6 * up, lean: 0, squash: 1 - 0.03 * up, armBack: 40 + 45 * up, armFront: 40 + 45 * up, head: 8 * up };
    }
    case "type": {
      const tap = wrap(frame, 8) < 4;
      return { ...rest, lean: 6, armBack: tap ? 62 : 56, armFront: tap ? 56 : 62, head: -4 + bob(frame, 16, 1.5) };
    }
    case "mix":
      return { ...rest, lean: bob(frame, 40, 3), armBack: 40 + 10 * Math.cos(frame * 0.3), armFront: 62 + 18 * Math.sin(frame * 0.3) };
    case "dig": {
      const swing = Math.sin((frame / 30) * 2 * Math.PI);
      return { lift: 0, lean: 10 + 8 * swing, squash: 1 - 0.04 * swing, armBack: 60 + 40 * swing, armFront: 60 + 40 * swing, head: 6 };
    }
    case "float":
      return { lift: -30 + bob(frame, 60, 18), lean: bob(frame, 120, 4), squash: 1 + bob(frame, 60, 0.02), armBack: 70 + bob(frame, 50, 15), armFront: 70 + bob(frame, 50, 15, 0.5), head: bob(frame, 70, 3) };
    case "read":
      return { ...rest, lean: -2, armBack: 52, armFront: 52, head: 10 + bob(frame, 100, 2) };
    case "wave": {
      const up = easeOutBack(clamp(frame / 10));
      return { ...rest, lean: -2 * up, armBack: 14, armFront: 12 + 138 * up + bob(frame, 14, 22) * up, head: -4 * up + bob(frame, 28, 3) };
    }
    case "facepalm": {
      const slap = easeOutBack(clamp(frame / 8));
      const sigh = bob(frame, 50, 2);
      return { lift: 0, lean: 8 * slap, squash: 1 - 0.03 * slap + bob(frame, 50, 0.01), armBack: 10, armFront: 12 + 152 * slap, head: 16 * slap + sigh };
    }
    case "dance": {
      const beat = (wrap(frame, 20) / 20) * 2 * Math.PI;
      const hop = Math.abs(Math.sin(beat));
      return {
        lift: -hop * 34,
        lean: Math.sin(beat / 2) * 10,
        squash: 0.94 + 0.1 * hop,
        armBack: 110 + 50 * Math.sin(beat),
        armFront: 110 - 50 * Math.sin(beat),
        head: Math.sin(beat / 2) * 8,
      };
    }
  }
}
