// Generated sound effects of a story short: a filtered-noise whoosh between
// beats, a sine chime on the code beat and a falling sting on the result.
// Noise comes from a seeded LCG, so every whoosh sounds the same.
import type { AudioEngine } from "./audio-engine";
/** Seed of the whoosh noise. */
export const WHOOSH_SEED = 1031;
/** `count` noise samples in [-1, 1) from a 32-bit LCG seeded with `seed`. Deterministic. */
export function noiseSamples(count: number, seed: number): Float32Array {
  const samples = new Float32Array(Math.max(0, Math.floor(count)));
  let state = seed >>> 0;
  for (let i = 0; i < samples.length; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    samples[i] = state / 2147483648 - 1;
  }
  return samples;
}
/** A short airy sweep, played as playback enters a beat. */
export function whoosh(engine: AudioEngine): void {
  const at = engine.now();
  if (at === null) return;
  engine.playNoise({ bus: "effects", start: at, duration: 0.45, gain: 0.22, fromHz: 400, toHz: 3200, seed: WHOOSH_SEED });
}
/** Two bright sine notes, played as the code beat starts. */
export function chime(engine: AudioEngine): void {
  const at = engine.now();
  if (at === null) return;
  engine.playTone({ bus: "effects", hz: 1318.5, start: at + 0.05, duration: 0.7, wave: "sine", gain: 0.12 });
  engine.playTone({ bus: "effects", hz: 1975.5, start: at + 0.17, duration: 0.8, wave: "sine", gain: 0.08 });
}
/** A low falling sting, played as the result beat starts. */
export function sting(engine: AudioEngine): void {
  const at = engine.now();
  if (at === null) return;
  engine.playTone({ bus: "effects", hz: 220, endHz: 110, start: at, duration: 0.9, wave: "sawtooth", gain: 0.1 });
  engine.playTone({ bus: "effects", hz: 330, endHz: 165, start: at, duration: 0.9, wave: "triangle", gain: 0.08 });
}
