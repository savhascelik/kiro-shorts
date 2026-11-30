/**
 * Reel_Feed_Validator: `validateReelFeed` and `parseReelFeedJson`
 * (Requirements 22.4–22.10).
 *
 * The validator walks the value depth-first in canonical key order
 * (`MANIFEST_KEYS`, `REEL_KEYS`, ...), reporting unknown keys after the known
 * fields of each object, and collects at most 100 Validation_Errors with
 * JSON Pointer paths (Requirement 22.5). Decisions:
 *
 * - Unknown keys are rejected with `unknown-field`, because the serializer
 *   would silently drop them and a Storyboard_JSON must not smuggle extra
 *   data to the player.
 * - Only own enumerable data properties are read; getters are never run.
 *   The walk is bounded by the fixed schema depth, so cyclic or shared
 *   references cannot cause unbounded recursion. Any exception from a hostile
 *   value (for example a throwing Proxy trap) is caught and reported as
 *   `invalid-input` at `""`, so the validator never throws (Requirement 22.4).
 * - A reel `durationInFrames` that is a positive integer but differs from
 *   the sum of its (all valid) scene durations is `duration-mismatch`;
 *   a non-positive or non-integer duration is `invalid-duration`
 *   (Requirement 22.7).
 * - Composition fields with any value other than the Composition_Defaults
 *   are `invalid-composition` (Requirement 22.7).
 * - On success the result carries a fresh canonical copy, never the input.
 */
import { COMPOSITION_KEYS, MANIFEST_KEYS, REEL_KEYS } from "./keys.js";
import {
  COMPOSITION_DEFAULTS,
  GENERATOR_NAME,
  REEL_KINDS,
  REEL_MODES,
  SCHEMA_VERSION,
} from "./types.js";
import type { Composition, Reel, ReelFeedManifest, ReelMode, Scene } from "./types.js";
import {
  MAX_VALIDATION_ERRORS,
  asArray,
  asEnum,
  asInteger,
  asString,
  childPath,
  isFull,
  isObject,
  readField,
  report,
  reportUnknownKeys,
} from "./validate-core.js";
import type { ValidationContext, ValidationError } from "./validate-core.js";
import { validatePersona } from "./validate-narrated.js";
import { peekSceneDuration, validateScene } from "./validate-scene.js";

/** Result of `validateReelFeed` / `parseReelFeedJson`. */
export type ValidateResult =
  | { ok: true; manifest: ReelFeedManifest }
  | { ok: false; errors: ValidationError[] };

/** Validates `composition` against the Composition_Defaults. */
function validateComposition(
  ctx: ValidationContext,
  value: unknown,
  path: string,
): Composition | undefined {
  if (!isObject(value)) {
    report(ctx, path, "wrong-type", "Expected a composition object.");
    return undefined;
  }
  for (const key of COMPOSITION_KEYS) {
    const fieldPath = childPath(path, key);
    const field = readField(ctx, value, key, fieldPath, true);
    if (field !== undefined && field !== COMPOSITION_DEFAULTS[key]) {
      report(ctx, fieldPath, "invalid-composition", `Expected the composition default ${COMPOSITION_DEFAULTS[key]}.`);
    }
  }
  reportUnknownKeys(ctx, value, path, COMPOSITION_KEYS);
  return { ...COMPOSITION_DEFAULTS };
}

/** Sum of the scene durations, or `undefined` if any scene duration is invalid. */
function sceneDurationSum(scenes: unknown): number | undefined {
  if (!Array.isArray(scenes)) return undefined;
  let sum = 0;
  for (let i = 0; i < scenes.length; i++) {
    const desc = Object.getOwnPropertyDescriptor(scenes, String(i));
    const d =
      desc !== undefined && desc.enumerable === true && "value" in desc
        ? peekSceneDuration(desc.value)
        : undefined;
    if (d === undefined) return undefined;
    sum += d;
  }
  return sum;
}

/** Validates one reel; `ids` collects the ids seen so far for uniqueness. */
function validateReel(
  ctx: ValidationContext,
  value: unknown,
  path: string,
  mode: ReelMode | undefined,
  ids: Set<string>,
): Reel | undefined {
  if (!isObject(value)) {
    report(ctx, path, "wrong-type", "Expected a reel object.");
    return undefined;
  }
  const field = (key: keyof Reel & string): unknown =>
    readField(ctx, value, key, childPath(path, key), true);

  const idValue = field("id");
  const id = idValue === undefined ? undefined : asString(ctx, idValue, childPath(path, "id"));
  if (id !== undefined) {
    if (ids.has(id)) report(ctx, childPath(path, "id"), "duplicate-reel-id", "Reel id is not unique.");
    ids.add(id);
  }
  const kindValue = field("kind");
  const kind =
    kindValue === undefined
      ? undefined
      : asEnum(ctx, kindValue, childPath(path, "kind"), REEL_KINDS, "unknown-reel-kind");
  const titleValue = field("title");
  const title = titleValue === undefined ? undefined : asString(ctx, titleValue, childPath(path, "title"));
  const personaPath = childPath(path, "persona");
  const personaValue = readField(ctx, value, "persona", personaPath, false);
  const persona =
    personaValue === undefined ? undefined : validatePersona(ctx, personaValue, personaPath, mode);

  const durationPath = childPath(path, "durationInFrames");
  const durationValue = field("durationInFrames");
  const duration =
    durationValue === undefined ? undefined : asInteger(ctx, durationValue, durationPath, 1, "invalid-duration");
  const scenesValue = field("scenes");
  const sum = sceneDurationSum(scenesValue);
  if (duration !== undefined && sum !== undefined && duration !== sum) {
    report(ctx, durationPath, "duration-mismatch", "Reel duration must equal the sum of its scene durations.");
  }

  let scenes: Scene[] | undefined;
  if (scenesValue !== undefined) {
    const scenesPath = childPath(path, "scenes");
    const items = asArray(ctx, scenesValue, scenesPath);
    if (items !== undefined) {
      scenes = [];
      for (let i = 0; i < items.length && !isFull(ctx); i++) {
        const scenePath = childPath(scenesPath, i);
        const item = readField(ctx, items, String(i), scenePath, true);
        if (item === undefined) continue;
        const scene = validateScene(ctx, item, scenePath, mode);
        if (scene !== undefined) scenes.push(scene);
      }
    }
  }
  reportUnknownKeys(ctx, value, path, REEL_KEYS);
  if (id === undefined || kind === undefined || title === undefined) return undefined;
  if (duration === undefined || scenes === undefined) return undefined;
  return { id, kind, title, ...(persona === undefined ? {} : { persona }), durationInFrames: duration, scenes };
}

/** Validates the manifest root; returns the canonical copy (meaningful only without errors). */
function validateManifest(ctx: ValidationContext, value: unknown): ReelFeedManifest | undefined {
  if (!isObject(value)) {
    report(ctx, "", "wrong-type", "Expected a manifest object.");
    return undefined;
  }
  const field = (key: keyof ReelFeedManifest & string): unknown =>
    readField(ctx, value, key, childPath("", key), true);

  const version = field("schemaVersion");
  if (version !== undefined) {
    if (typeof version !== "number") report(ctx, "/schemaVersion", "wrong-type", "Expected a number.");
    else if (version !== SCHEMA_VERSION) {
      report(ctx, "/schemaVersion", "unknown-schema-version", `Expected schema version ${SCHEMA_VERSION}.`);
    }
  }
  const modeValue = field("mode");
  const mode =
    modeValue === undefined ? undefined : asEnum(ctx, modeValue, "/mode", REEL_MODES, "invalid-value");
  const generator = field("generator");
  if (generator !== undefined && asString(ctx, generator, "/generator") !== undefined) {
    if (generator !== GENERATOR_NAME) {
      report(ctx, "/generator", "invalid-value", `Expected generator ${GENERATOR_NAME}.`);
    }
  }
  const compositionValue = field("composition");
  const composition =
    compositionValue === undefined ? undefined : validateComposition(ctx, compositionValue, "/composition");
  const sourceValue = field("source");
  const source = sourceValue === undefined ? undefined : asString(ctx, sourceValue, "/source");

  let reels: Reel[] | undefined;
  const reelsValue = field("reels");
  if (reelsValue !== undefined) {
    const items = asArray(ctx, reelsValue, "/reels");
    if (items !== undefined) {
      reels = [];
      const ids = new Set<string>();
      for (let i = 0; i < items.length && !isFull(ctx); i++) {
        const reelPath = childPath("/reels", i);
        const item = readField(ctx, items, String(i), reelPath, true);
        if (item === undefined) continue;
        const reel = validateReel(ctx, item, reelPath, mode, ids);
        if (reel !== undefined) reels.push(reel);
      }
    }
  }
  reportUnknownKeys(ctx, value, "", MANIFEST_KEYS);
  if (mode === undefined || composition === undefined || source === undefined) return undefined;
  if (reels === undefined) return undefined;
  return { schemaVersion: SCHEMA_VERSION, mode, generator: GENERATOR_NAME, composition, source, reels };
}

/**
 * Validates an unknown value against the ReelFeedManifest schema
 * (Requirements 22.4, 22.5, 22.7–22.10). Never throws.
 */
export function validateReelFeed(value: unknown): ValidateResult {
  const ctx: ValidationContext = { errors: [] };
  let manifest: ReelFeedManifest | undefined;
  try {
    manifest = validateManifest(ctx, value);
  } catch {
    manifest = undefined;
    if (ctx.errors.length >= MAX_VALIDATION_ERRORS) ctx.errors.pop();
    report(ctx, "", "invalid-input", "The value could not be inspected safely.");
  }
  if (ctx.errors.length > 0) return { ok: false, errors: ctx.errors };
  if (manifest === undefined) {
    // Defensive: every path that leaves `manifest` undefined reports an error.
    return { ok: false, errors: [{ path: "", code: "invalid-input", message: "The value is not a manifest." }] };
  }
  return { ok: true, manifest };
}

/**
 * Parses JSON text and validates it (Requirement 22.6). Text that is not
 * valid JSON yields a single `invalid-json` error at path `""`.
 */
export function parseReelFeedJson(text: string): ValidateResult {
  let value: unknown;
  try {
    if (typeof text !== "string") throw new TypeError("not a string");
    value = JSON.parse(text);
  } catch {
    return { ok: false, errors: [{ path: "", code: "invalid-json", message: "Text is not valid JSON." }] };
  }
  return validateReelFeed(value);
}
