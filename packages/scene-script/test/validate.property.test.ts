import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  BEAT_KINDS,
  CAST_IDS,
  MOODS,
  fallbackSceneScript,
  fallbackShot,
  isSceneScript,
  mergeShots,
  validateShots,
  type BeatKind,
  type FallbackContext,
} from "../src/index";
/** Storyboard-shaped beats: hook first, result last, work or code between. */
const beats = fc
  .array(fc.constantFrom<BeatKind>("work", "code"), { minLength: 1, maxLength: 4 })
  .map((middle): BeatKind[] => ["hook", ...middle, "result"]);
const context: fc.Arbitrary<FallbackContext> = fc.record({
  seed: fc.string({ maxLength: 200 }),
  narrator: fc.constantFrom(...CAST_IDS),
  mood: fc.constantFrom(...MOODS),
  beats,
  workflow: fc.boolean(),
  testsPassed: fc.nat(50),
  testsFailed: fc.nat(50),
});
describe("scene script properties", () => {
  it("validateShots never throws on arbitrary JSON", () => {
    fc.assert(
      fc.property(fc.jsonValue(), fc.array(fc.constantFrom(...BEAT_KINDS), { maxLength: 7 }), (value, kinds) => {
        expect(() => validateShots(value, { beats: kinds, isSafeText: () => true })).not.toThrow();
        expect(() => isSceneScript(value, kinds)).not.toThrow();
      }),
    );
  });
  it("validateShots never throws on arrays of shot-like objects", () => {
    const shotLike = fc.record({ set: fc.jsonValue(), camera: fc.jsonValue(), cast: fc.jsonValue(), props: fc.jsonValue(), effects: fc.jsonValue(), headline: fc.jsonValue() });
    fc.assert(
      fc.property(beats, fc.array(shotLike, { maxLength: 6 }), (kinds, value) => {
        expect(() => validateShots(value, { beats: kinds, isSafeText: () => true })).not.toThrow();
      }),
    );
  });
  it("fallbackSceneScript always passes isSceneScript", () => {
    fc.assert(fc.property(context, (ctx) => isSceneScript(fallbackSceneScript(ctx), ctx.beats)));
  });
  it("mergeShots with random nulls always passes isSceneScript", () => {
    fc.assert(
      fc.property(context, fc.array(fc.boolean(), { maxLength: 6 }), (ctx, keep) => {
        const shots = ctx.beats.map((beat, index) => (keep[index] === true ? fallbackShot(beat, { ...ctx, seed: "other" }, index) : null));
        return isSceneScript(mergeShots(shots, ctx), ctx.beats);
      }),
    );
  });
});
