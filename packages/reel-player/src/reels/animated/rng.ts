// Seeded randomness of the animated shots: a string hash and mulberry32.
// The same seed always gives the same sequence, so every frame of a shot is
// reproducible from its input data. Never Math.random (reel-rendering.md).
/** A non-negative 32-bit hash of `text` (FNV-1a with a final mix). */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}
/** mulberry32 from a 32-bit state: each call of the result returns the next float in [0, 1). */
export function mulberry32(state: number): () => number {
  let a = state >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** A fresh sequence for `seed`: calling `next()` gives the same floats in [0, 1) for the same seed. */
export function seeded(seed: string): () => number {
  return mulberry32(hashString(seed));
}
/** One seeded float in [0, 1) for (`seed`, `index`), without keeping a sequence. */
export function randomAt(seed: string, index: number): number {
  return mulberry32(hashString(`${seed}#${index}`))();
}
/** A seeded float in [min, max). */
export function between(next: () => number, min: number, max: number): number {
  return min + next() * (max - min);
}
