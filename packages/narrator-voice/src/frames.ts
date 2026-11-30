/**
 * Voice clip timing. A clip's length in frames comes straight from the
 * sample count Kokoro returns, so scene durations follow the real speech.
 */

/** Frames per second of every reel (Composition_Defaults). */
export const REEL_FPS = 30;

/** Silence kept after each clip before the scene ends (0.5 s). */
export const TAIL_FRAMES = 15;

/** Frames a clip of `sampleCount` samples at `samplingRate` Hz needs, plus the tail. */
export function clipFrames(sampleCount: number, samplingRate: number): number {
  if (!Number.isFinite(sampleCount) || sampleCount <= 0 || !Number.isFinite(samplingRate) || samplingRate <= 0) {
    return TAIL_FRAMES;
  }
  return Math.ceil((sampleCount * REEL_FPS) / samplingRate) + TAIL_FRAMES;
}
