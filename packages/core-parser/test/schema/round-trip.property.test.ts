// Property-based test for the canonical serializer / parser pair.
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
import { redactSecrets } from "../../src/redact";

// ---------------------------------------------------------------------------
// Generator of valid ReelFeedManifests (local to this file).
// ---------------------------------------------------------------------------

/** True when the Secret_Redactor leaves `text` unchanged (path-aware, as the validator checks). */
function isStable(text: string, path?: string): boolean {
  const result = redactSecrets(text, path === undefined ? undefined : { path });
  return result.ok && result.text === text;
}

/**
 * Benign alphabet: no `=` or `:` (so no Env_Assignment or connection
 * string), plus characters that exercise JSON escaping (quote, backslash,
 * control characters), a non-BMP emoji, and a lone surrogate.
 */
const CHARS = [
  ..."abcdefxyz019 -_./",
  '"',
  "\\",
  "\n",
  "\t",
  "\u0001",
  "é",
  "😀",
  "\uD800",
];
const charArb = fc.constantFrom(...CHARS);

/** A redaction-stable string; `path` enables Env_File rules for code lines. */
const benign = (maxLength = 20, path?: string): fc.Arbitrary<string> =>
  fc.string({ unit: charArb, maxLength }).filter((s) => isStable(s, path));

/** Optional value: either absent (key omitted) or present. */
const opt = <T>(arb: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> =>
  fc.option(arb, { nil: undefined });

const INCLUSION_MODES = ["always", "fileMatch", "manual", "auto", "unknown"] as const;

const durationArb = fc.integer({ min: 1, max: 100_000 });
const countArb = fc.integer({ min: 0, max: 1_000 });

const codeStepArb = (path: string | undefined): fc.Arbitrary<CodeStep> =>
  fc
    .record({
      code: fc.array(benign(20, path), { maxLength: MAX_WINDOW_LINES }),
      startLine: fc.integer({ min: 0, max: 100_000 }),
    })
    .map(({ code, startLine }) => ({ code, startLine }));

/** Copies only the defined entries, so the manifest has no `undefined` keys. */
function compact(fields: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/** Any scene kind with any subset of the optional fields; narration only when narrated. */
const sceneArb = (mode: ReelMode): fc.Arbitrary<Scene> =>
  opt(benign(30)).chain((path) =>
    fc
      .record({
        kind: fc.constantFrom(...SCENE_KINDS),
        durationInFrames: durationArb,
        title: opt(benign()),
        text: opt(benign()),
        summary: opt(benign()),
        language: opt(benign(10)),
        before: opt(codeStepArb(path)),
        after: opt(codeStepArb(path)),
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
      .map((fields) => compact({ ...fields, path }) as unknown as Scene),
  );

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
// Property 18
// ---------------------------------------------------------------------------

describe("serializeReelFeed / parseReelFeedJson (property)", () => {
  // Feature: core-parser-engine, Property 18: Manifest serialize/parse round-trip
  // **Validates: Requirements 22.2**
  it("parseReelFeedJson(serializeReelFeed(m)) returns a manifest deep-equal to m", () => {
    fc.assert(
      fc.property(manifestArb, (m) => {
        // Sanity: the generator only produces valid manifests.
        const validated = validateReelFeed(m);
        expect(validated).toStrictEqual({ ok: true, manifest: m });

        const parsed = parseReelFeedJson(serializeReelFeed(m));
        expect(parsed).toStrictEqual({ ok: true, manifest: m });
      }),
      { numRuns: 100 },
    );
  });
});
