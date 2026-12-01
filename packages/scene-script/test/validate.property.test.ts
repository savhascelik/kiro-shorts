import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  BEAT_KINDS,
  CAST_IDS,
  MOODS,
  fallbackSceneScript,
  fallbackShot,
  isSceneScript,
  MAX_ISSUE_CHARS,
  MAX_ISSUES,
  mergeShots,
  shotIssues,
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
  it("shotIssues never throws and agrees with validateShots", () => {
    const shotLike = fc.record({ set: fc.jsonValue(), camera: fc.jsonValue(), cast: fc.jsonValue(), props: fc.jsonValue(), effects: fc.jsonValue(), headline: fc.jsonValue() });
    const value = fc.oneof(fc.jsonValue(), fc.array(shotLike, { maxLength: 6 }), fc.array(fc.jsonValue(), { maxLength: 6 }));
    fc.assert(
      fc.property(value, fc.array(fc.constantFrom(...BEAT_KINDS), { maxLength: 7 }), fc.boolean(), (shots, kinds, requireCode) => {
        const ctx = { beats: kinds, isSafeText: () => true, requireCode };
        let issues: string[] = [];
        expect(() => {
          issues = shotIssues(shots, ctx);
        }).not.toThrow();
        expect(issues.length).toBeLessThanOrEqual(MAX_ISSUES);
        for (const issue of issues) expect(issue.length).toBeLessThanOrEqual(MAX_ISSUE_CHARS);
        const checked = validateShots(shots, ctx);
        expect(issues.length === 0).toBe(checked !== null && checked.every((shot) => shot !== null));
      }),
    );
  });
  it("shotIssues is empty exactly for valid fallback shots and names the shot it rejects", () => {
    fc.assert(
      fc.property(context, fc.nat(5), (ctx, broken) => {
        const shots: unknown[] = fallbackSceneScript(ctx).shots;
        const scope = { beats: ctx.beats, isSafeText: () => true, requireCode: true };
        expect(shotIssues(shots, scope)).toEqual([]);
        const index = broken % shots.length;
        shots[index] = { ...(shots[index] as object), set: "nowhere" };
        expect(shotIssues(shots, scope)).toEqual([`shots[${index}].set: "nowhere" is not in the vocabulary`]);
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
