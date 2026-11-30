/**
 * Canonical ReelFeedManifest serializer (Requirement 22.1–22.3).
 *
 * A hand-written emitter walks the typed manifest in the fixed schema key
 * order from `keys.ts` (not insertion or sorted order) and writes:
 * - two-space indentation, `"key": value` separators;
 * - LF line endings only, and exactly one trailing newline;
 * - empty arrays as `[]` (and an empty object as `{}`).
 *
 * The output text is a pure function of the manifest's schema fields, so
 * deeply equal manifests produce byte-identical text (Requirement 22.3), and
 * it is the same text `JSON.stringify(canonical, null, 2) + "\n"` would give
 * for the canonical object, so `JSON.parse`/`parseReelFeedJson` round-trips it
 * (Requirement 22.2).
 *
 * Documented choices:
 * - Optional keys whose value is `undefined` are omitted.
 * - Keys not in the schema (extra runtime properties) are ignored.
 * - Strings are escaped with `JSON.stringify`, which is deterministic.
 * - Non-finite numbers (`NaN`, `Infinity`) are written as `null`, matching
 *   `JSON.stringify`; `-0` is written as `0`. The validator rejects such
 *   manifests, so they never round-trip, but the serializer never throws.
 */

import {
  CODE_STEP_KEYS,
  COMPOSITION_KEYS,
  MANIFEST_KEYS,
  REEL_KEYS,
  SCENE_KEYS,
} from "./keys.js";
import type { CodeStep, Composition, Reel, ReelFeedManifest, Scene } from "./types.js";

/** One indentation level. */
const INDENT = "  ";

/** Writes one value (e.g. an array item) whose first line starts at `depth`. */
type Emit = (value: unknown, depth: number) => string;

/** Writes a JSON primitive (string, number, boolean, null). */
function emitPrimitive(value: unknown): string {
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    // JSON.stringify writes non-finite numbers as `null` and `-0` as `0`.
    return JSON.stringify(value);
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  return "null";
}

/** Writes an array whose items are emitted by `item` at `depth + 1`. */
function emitArray(items: readonly unknown[], depth: number, item: Emit): string {
  if (items.length === 0) {
    return "[]";
  }
  const inner = INDENT.repeat(depth + 1);
  const lines: string[] = [];
  for (const entry of items) {
    lines.push(inner + item(entry, depth + 1));
  }
  return "[\n" + lines.join(",\n") + "\n" + INDENT.repeat(depth) + "]";
}

/**
 * Writes an object with `keys` in order, skipping `undefined` values. Each
 * present field is written by `field(key, value, depth + 1)`.
 */
function emitObject<T>(
  value: T,
  keys: readonly (keyof T & string)[],
  depth: number,
  field: (key: keyof T & string, fieldValue: unknown, depth: number) => string,
): string {
  const inner = INDENT.repeat(depth + 1);
  const lines: string[] = [];
  for (const key of keys) {
    const fieldValue: unknown = value[key];
    if (fieldValue === undefined) {
      continue;
    }
    lines.push(inner + JSON.stringify(key) + ": " + field(key, fieldValue, depth + 1));
  }
  if (lines.length === 0) {
    return "{}";
  }
  return "{\n" + lines.join(",\n") + "\n" + INDENT.repeat(depth) + "}";
}

/** Writes a string array (e.g. code lines, criteria). */
function emitStringArray(value: unknown, depth: number): string {
  return Array.isArray(value) ? emitArray(value, depth, emitPrimitive) : emitPrimitive(value);
}

/** Writes a `Composition` in canonical key order. */
function emitComposition(value: Composition, depth: number): string {
  return emitObject(value, COMPOSITION_KEYS, depth, (_key, fieldValue) =>
    emitPrimitive(fieldValue),
  );
}

/** Writes a `CodeStep` in canonical key order. */
function emitCodeStep(value: CodeStep, depth: number): string {
  return emitObject(value, CODE_STEP_KEYS, depth, (key, fieldValue, fieldDepth) =>
    key === "code" ? emitStringArray(fieldValue, fieldDepth) : emitPrimitive(fieldValue),
  );
}

/** Writes a `Scene` in canonical key order. */
function emitScene(value: Scene, depth: number): string {
  return emitObject(value, SCENE_KEYS, depth, (key, fieldValue, fieldDepth) => {
    switch (key) {
      case "before":
      case "after":
        return emitCodeStep(fieldValue as CodeStep, fieldDepth);
      case "criteria":
        return emitStringArray(fieldValue, fieldDepth);
      default:
        return emitPrimitive(fieldValue);
    }
  });
}

/** Writes a `Reel` in canonical key order. */
function emitReel(value: Reel, depth: number): string {
  return emitObject(value, REEL_KEYS, depth, (key, fieldValue, fieldDepth) =>
    key === "scenes"
      ? emitArray(fieldValue as readonly unknown[], fieldDepth, (scene, d) =>
          emitScene(scene as Scene, d),
        )
      : emitPrimitive(fieldValue),
  );
}

/**
 * Serializes a ReelFeedManifest to canonical JSON text: fixed schema key
 * order, two-space indentation, LF line endings, one trailing newline
 * (Requirement 22.1). Byte-stable for deeply equal manifests (Requirement
 * 22.3) and round-trips through `parseReelFeedJson` (Requirement 22.2).
 */
export function serializeReelFeed(manifest: ReelFeedManifest): string {
  const text = emitObject(manifest, MANIFEST_KEYS, 0, (key, fieldValue, fieldDepth) => {
    switch (key) {
      case "composition":
        return emitComposition(fieldValue as Composition, fieldDepth);
      case "reels":
        return emitArray(fieldValue as readonly unknown[], fieldDepth, (reel, d) =>
          emitReel(reel as Reel, d),
        );
      default:
        return emitPrimitive(fieldValue);
    }
  });
  return text + "\n";
}
