/**
 * Scene and CodeStep validation for the Reel_Feed_Validator
 * (Requirements 22.7–22.10).
 *
 * Fields are walked in the canonical `SCENE_KEYS` / `CODE_STEP_KEYS` order,
 * then unknown keys are reported, so errors come out depth-first in the same
 * order `serializeReelFeed` writes the fields (Requirement 22.5).
 *
 * Only `kind` and `durationInFrames` are required on a scene
 * (`SCENE_REQUIRED_KEYS`); every other field is optional but type-checked.
 * Code lines of a scene that carries a string `path` are re-redacted with
 * that path, so Env_File rules apply to them exactly as the Redaction_Pipeline
 * applied them (Requirement 22.10). All other strings are re-redacted
 * without a path.
 */
import { MAX_WINDOW_LINES } from "../diff/window.js";
import type { InclusionMode } from "../kiro/types.js";
import { CODE_STEP_KEYS, SCENE_KEYS, SCENE_REQUIRED_KEYS } from "./keys.js";
import { HOOK_ACTION_TYPES, MAX_NARRATION_LENGTH, SCENE_KINDS } from "./types.js";
import type { CodeStep, ReelMode, Scene } from "./types.js";
import {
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
import type { ValidationContext } from "./validate-core.js";
import { validateAudioSrc } from "./validate-narrated.js";

/** Every InclusionMode a steering scene may carry, including `unknown`. */
const INCLUSION_MODES: readonly InclusionMode[] = Object.freeze([
  "always",
  "fileMatch",
  "manual",
  "auto",
  "unknown",
] as const);

/** Optional scene fields whose value is a plain string. */
const STRING_FIELDS: ReadonlySet<string> = new Set([
  "title",
  "text",
  "summary",
  "path",
  "language",
  "fileMatchPattern",
  "trigger",
  "matcher",
  "command",
  "prompt",
]);

/** Validates an array of strings, each re-redacted with `envPath`. */
function validateStringArray(
  ctx: ValidationContext,
  value: unknown,
  path: string,
  envPath?: string,
): string[] | undefined {
  const items = asArray(ctx, value, path);
  if (items === undefined) return undefined;
  const out: string[] = [];
  for (let i = 0; i < items.length && !isFull(ctx); i++) {
    const itemPath = childPath(path, i);
    const item = readField(ctx, items, String(i), itemPath, true);
    if (item === undefined) continue;
    const text = asString(ctx, item, itemPath, envPath);
    if (text !== undefined) out.push(text);
  }
  return out;
}

/** Validates one CodeStep (`before` / `after`) of a code scene. */
export function validateCodeStep(
  ctx: ValidationContext,
  value: unknown,
  path: string,
  envPath: string | undefined,
): CodeStep | undefined {
  if (!isObject(value)) {
    report(ctx, path, "wrong-type", "Expected a code step object.");
    return undefined;
  }
  const codePath = childPath(path, "code");
  const codeValue = readField(ctx, value, "code", codePath, true);
  let code: string[] | undefined;
  if (codeValue !== undefined) {
    if (Array.isArray(codeValue) && codeValue.length > MAX_WINDOW_LINES) {
      report(ctx, codePath, "code-step-too-long", `A code step may have at most ${MAX_WINDOW_LINES} lines.`);
    }
    code = validateStringArray(ctx, codeValue, codePath, envPath);
  }
  const linePath = childPath(path, "startLine");
  const lineValue = readField(ctx, value, "startLine", linePath, true);
  const startLine =
    lineValue === undefined ? undefined : asInteger(ctx, lineValue, linePath, 0, "invalid-value");
  reportUnknownKeys(ctx, value, path, CODE_STEP_KEYS);
  if (code === undefined || startLine === undefined) return undefined;
  return { code, startLine };
}

/** Validates `narration` under the manifest `mode` (Requirements 22.8, 22.9). */
function validateNarration(
  ctx: ValidationContext,
  value: unknown,
  path: string,
  mode: ReelMode | undefined,
): string | undefined {
  if (mode === "deterministic") {
    report(ctx, path, "narration-in-deterministic-mode", "Narration is only allowed in narrated mode.");
  }
  const text = asString(ctx, value, path);
  if (text !== undefined && mode !== "deterministic" && text.length > MAX_NARRATION_LENGTH) {
    report(ctx, path, "narration-too-long", `Narration may have at most ${MAX_NARRATION_LENGTH} characters.`);
  }
  return text;
}

/** Validates one present scene field, returning its canonical value. */
function validateSceneField(
  ctx: ValidationContext,
  key: keyof Scene & string,
  value: unknown,
  path: string,
  mode: ReelMode | undefined,
  envPath: string | undefined,
): unknown {
  if (STRING_FIELDS.has(key)) return asString(ctx, value, path);
  switch (key) {
    case "kind":
      return asEnum(ctx, value, path, SCENE_KINDS, "invalid-value");
    case "durationInFrames":
      return asInteger(ctx, value, path, 1, "invalid-duration");
    case "before":
    case "after":
      return validateCodeStep(ctx, value, path, envPath);
    case "criteria":
      return validateStringArray(ctx, value, path);
    case "completedTasks":
    case "totalTasks":
      return asInteger(ctx, value, path, 0, "invalid-value");
    case "inclusion":
      return asEnum(ctx, value, path, INCLUSION_MODES, "invalid-value");
    case "actionType":
      return asEnum(ctx, value, path, HOOK_ACTION_TYPES, "invalid-value");
    case "narration":
      return validateNarration(ctx, value, path, mode);
    case "audioSrc":
      return validateAudioSrc(ctx, value, path, mode);
    default:
      return undefined;
  }
}

/**
 * Validates one scene. Returns a fresh canonical copy, or `undefined` when
 * the scene is not an object (other errors are left to the caller's count).
 */
export function validateScene(
  ctx: ValidationContext,
  value: unknown,
  path: string,
  mode: ReelMode | undefined,
): Scene | undefined {
  if (!isObject(value)) {
    report(ctx, path, "wrong-type", "Expected a scene object.");
    return undefined;
  }
  const required: readonly string[] = SCENE_REQUIRED_KEYS;
  const pathDesc = Object.getOwnPropertyDescriptor(value, "path");
  const rawPath: unknown =
    pathDesc !== undefined && pathDesc.enumerable === true && "value" in pathDesc
      ? pathDesc.value
      : undefined;
  const envPath = typeof rawPath === "string" ? rawPath : undefined;
  const out: Record<string, unknown> = {};
  for (const key of SCENE_KEYS) {
    if (isFull(ctx)) break;
    const fieldPath = childPath(path, key);
    const field = readField(ctx, value, key, fieldPath, required.includes(key));
    if (field === undefined) continue;
    const canonical = validateSceneField(ctx, key, field, fieldPath, mode, envPath);
    if (canonical !== undefined) out[key] = canonical;
  }
  reportUnknownKeys(ctx, value, path, SCENE_KEYS);
  // Sound once the caller sees zero errors: every present field was checked
  // against its schema type above and copied into `out`.
  return out as unknown as Scene;
}

/**
 * Reads a scene's `durationInFrames` without reporting anything; returns it
 * when it is a positive safe integer, otherwise `undefined`.
 */
export function peekSceneDuration(value: unknown): number | undefined {
  if (!isObject(value)) return undefined;
  const desc = Object.getOwnPropertyDescriptor(value, "durationInFrames");
  if (desc === undefined || !("value" in desc) || desc.enumerable !== true) return undefined;
  const d: unknown = desc.value;
  return typeof d === "number" && Number.isSafeInteger(d) && d >= 1 ? d : undefined;
}
