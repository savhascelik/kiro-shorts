import type { Scene } from "@kiro-shorts/core-parser";

/** Time slot of one Scene inside its Reel, in frames. */
export interface SceneSlot {
  /** First frame of the slot: the sum of all preceding Scene durations. */
  from: number;
  /** Length of the slot: the Scene's own `durationInFrames`. */
  durationInFrames: number;
}

/**
 * Computes one slot per Scene, in order, as a running sum of durations
 * (Requirement 7.1). Slot 0 starts at frame 0, each slot starts where the
 * previous one ends, and the last slot ends at the sum of all durations,
 * which equals `reel.durationInFrames` for a valid manifest.
 *
 * Pure and deterministic: depends only on the Scene durations.
 */
export function sceneSlots(scenes: readonly Scene[]): SceneSlot[] {
  const slots: SceneSlot[] = [];
  let from = 0;
  for (const scene of scenes) {
    slots.push({ from, durationInFrames: scene.durationInFrames });
    from += scene.durationInFrames;
  }
  return slots;
}
