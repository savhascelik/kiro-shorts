// Property-based test: the canonical serializer is byte-stable.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  COMPOSITION_DEFAULTS,
  GENERATOR_NAME,
  HOOK_ACTION_TYPES,
  MAX_NARRATION_LENGTH,
  REEL_KINDS,
  SCENE_KINDS,
  SCHEMA_VERSION,
  parseReelFeedJson,
  serializeReelFeed,
  validateReelFeed,
} from "../../src/schema";
import type { CodeStep, Reel, ReelFeedManifest, ReelMode, Scene } from "../../src/schema";
import { MAX_WINDOW_LINES } from "../../src/diff";

// ---------------------------------------------------------------------------
// Generator of valid ReelFeedManifests (local to this file).
// ---------------------------------------------------------------------------

/**
 * Benign alphabet that cannot form a Secret, so no filtering is needed:
 * - no `=` (no Env_Assignment), no `:` (no Connection_String_Password);
 * - no upper case (no PEM marker, no `AKIA` / `AIza` token);
 * - no `_`, `k`, or `b` (no `ghp_`, `github_pat_`, `sk-`, `xoxb-`, `bearer`).
 * It still exercises JSON escaping and unicode: quote, backslash, CR, LF,
 * tab, control characters, U+2028, accented and CJK letters, and emoji.
 */
const CHARS = [
  ..."acdefghijmnopqrstuvwxyz0123456789 -.",
  '"',
  "\\",
  "\n",
  "\r",
  "\t",
  "\u0000",
  "\u001f",
  "\u2028",
  "é",
  "漢",
  "🎃",
  "👻",
];
const charArb = fc.constantFrom(...CHARS);

const benign = (maxLength = 20): fc.Arbitrary<string> => fc.string({ unit: charArb, maxLength });

/** Optional value: either absent (key omitted) or present. */
const opt = <T>(arb: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> =>
  fc.option(arb, { nil: undefined });

const INCLUSION_MODES = ["always", "fileMatch", "manual", "auto", "unknown"] as const;

const durationArb = fc.integer({ min: 1, max: 100_000 });
const countArb = fc.integer({ min: 0, max: 1_000 });

// `.map` rebuilds a plain object (fc.record may yield null-prototype objects).
const codeStepArb: fc.Arbitrary<CodeStep> = fc
  .record({
    code: fc.array(benign(), { maxLength: MAX_WINDOW_LINES }),
    startLine: fc.integer({ min: 0, max: 100_000 }),
  })
  .map(({ code, startLine }) => ({ code, startLine }));

/** Drops `undefined` entries so the manifest carries no absent-valued keys. */
function defined(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
}

/** Any scene kind with any subset of optional fields; narration only when narrated. */
const sceneArb = (mode: ReelMode): fc.Arbitrary<Scene> =>
  fc
    .record({
      kind: fc.constantFrom(...SCENE_KINDS),
      durationInFrames: durationArb,
      title: opt(benign()),
      text: opt(benign()),
      summary: opt(benign()),
      path: opt(benign(30)),
      language: opt(benign(10)),
      before: opt(codeStepArb),
      after: opt(codeStepArb),
      criteria: opt(fc.array(benign(), { maxLength: 3 })),
      completedTasks: opt(countArb),
      totalTasks: opt(countArb),
      inclusion: opt(fc.constantFrom(...INCLUSION_MODES)),
      fileMatchPattern: opt(benign()),
      trigger: opt(benign()),
      matcher: opt(benign()),
      actionType: opt(fc.constantFrom(...HOOK_ACTION_TYPES)),
      command: opt(benign()),
      prompt: opt(benign()),
      narration:
        mode === "narrated"
          ? opt(benign(MAX_NARRATION_LENGTH).filter((s) => s.length <= MAX_NARRATION_LENGTH))
          : fc.constant(undefined),
    })
    .map((fields) => defined(fields) as unknown as Scene);

const reelArb = (mode: ReelMode): fc.Arbitrary<Reel> =>
  fc
    .record({
      id: benign(15),
      kind: fc.constantFrom(...REEL_KINDS),
      title: benign(),
      scenes: fc.array(sceneArb(mode), { minLength: 1, maxLength: 4 }),
    })
    .map(({ id, kind, title, scenes }) => ({
      id,
      kind,
      title,
      durationInFrames: scenes.reduce((sum, s) => sum + s.durationInFrames, 0),
      scenes,
    }));

const manifestArb: fc.Arbitrary<ReelFeedManifest> = fc
  .constantFrom<ReelMode>("deterministic", "narrated")
  .chain((mode) =>
    fc
      .record({
        source: benign(40),
        reels: fc.uniqueArray(reelArb(mode), { selector: (r) => r.id, maxLength: 5 }),
      })
      .map(({ source, reels }) => ({
        schemaVersion: SCHEMA_VERSION,
        mode,
        generator: GENERATOR_NAME,
        composition: { ...COMPOSITION_DEFAULTS },
        source,
        reels,
      })),
  );

// ---------------------------------------------------------------------------
// Key-shuffling deep clone
// ---------------------------------------------------------------------------

/**
 * Deep-clones `value`, rebuilding every plain object with its keys inserted
 * in a permutation chosen by fast-check. Array element order is preserved.
 */
function shuffledClone(value: unknown, g: fc.GeneratorValue): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => shuffledClone(item, g));
  }
  if (typeof value === "object" && value !== null) {
    const keys = Object.keys(value);
    const order = g(fc.shuffledSubarray, keys, {
      minLength: keys.length,
      maxLength: keys.length,
    });
    const out: Record<string, unknown> = {};
    for (const key of order) {
      out[key] = shuffledClone((value as Record<string, unknown>)[key], g);
    }
    return out;
  }
  return value;
}

// ---------------------------------------------------------------------------
// Property 19
// ---------------------------------------------------------------------------

describe("serializeReelFeed byte stability (property)", () => {
  // Feature: core-parser-engine, Property 19: Serializer is byte-stable
  // **Validates: Requirements 22.3**
  it("deeply equal manifests serialize to byte-identical canonical text", () => {
    fc.assert(
      fc.property(manifestArb, fc.gen(), (m, g) => {
        // Sanity: the generator only produces valid manifests.
        expect(validateReelFeed(m).ok).toBe(true);

        const text = serializeReelFeed(m);

        // Serializing the same manifest twice is identical.
        expect(serializeReelFeed(m)).toBe(text);

        // A deep clone with shuffled key insertion order is identical.
        const clone = shuffledClone(m, g) as ReelFeedManifest;
        expect(clone).toStrictEqual(m);
        expect(serializeReelFeed(clone)).toBe(text);

        // Re-serializing the parsed manifest is identical.
        const parsed = parseReelFeedJson(text);
        expect(parsed.ok).toBe(true);
        if (parsed.ok) {
          expect(serializeReelFeed(parsed.manifest)).toBe(text);
        }

        // Format: LF only, exactly one trailing newline, two-space indentation.
        expect(text.includes("\r")).toBe(false);
        expect(text.endsWith("\n")).toBe(true);
        expect(text.endsWith("\n\n")).toBe(false);
        for (const line of text.slice(0, -1).split("\n")) {
          const indent = /^ */.exec(line)![0].length;
          expect(indent % 2).toBe(0);
          expect(line.charAt(indent)).not.toBe("\t");
        }
        expect(text).toBe(JSON.stringify(JSON.parse(text), null, 2) + "\n");
      }),
      { numRuns: 100 },
    );
  });
});
