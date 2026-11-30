/**
 * Shared machinery for the Reel_Feed_Validator (Requirement 22.4–22.10).
 *
 * - Errors are collected into a `ValidationContext` in depth-first order and
 *   capped at `MAX_VALIDATION_ERRORS` (Requirement 22.5).
 * - Paths are RFC 6901 JSON Pointers: `""` is the root, each token is
 *   prefixed with `/`, and `~` / `/` inside a token become `~0` / `~1`.
 * - Only own, enumerable data properties are read. An accessor (getter)
 *   property is never invoked and is reported as `wrong-type`. A property
 *   whose value is `undefined` counts as absent, matching JSON semantics.
 * - Messages never echo input values, so a Secret in a value or key can
 *   never leak through a Validation_Error (Requirement 22.10).
 */
import { redactSecrets } from "../redact/redact-secrets.js";

/** Every Validation_Error code the validator can emit. */
export type ValidationErrorCode =
  | "invalid-json"
  | "invalid-input"
  | "wrong-type"
  | "missing-field"
  | "unknown-field"
  | "invalid-value"
  | "unknown-schema-version"
  | "unknown-reel-kind"
  | "invalid-composition"
  | "duplicate-reel-id"
  | "invalid-duration"
  | "duration-mismatch"
  | "code-step-too-long"
  | "narration-in-deterministic-mode"
  | "narration-too-long"
  | "persona-in-deterministic-mode"
  | "audio-in-deterministic-mode"
  | "invalid-audio-src"
  | "unredacted-secret";

/** Validation_Error: a JSON Pointer `path`, a stable `code`, and a message. */
export interface ValidationError {
  path: string;
  code: ValidationErrorCode;
  message: string;
}

/** Maximum number of Validation_Errors reported (Requirement 22.5). */
export const MAX_VALIDATION_ERRORS = 100;

/** Mutable error collector threaded through one validation run. */
export interface ValidationContext {
  readonly errors: ValidationError[];
}

/** A plain (non-array) object whose own properties may be read. */
export type JsonObject = { readonly [key: string]: unknown };

/** True once the error limit is reached; walkers stop descending. */
export function isFull(ctx: ValidationContext): boolean {
  return ctx.errors.length >= MAX_VALIDATION_ERRORS;
}

/** Records one error unless the limit is already reached. */
export function report(
  ctx: ValidationContext,
  path: string,
  code: ValidationErrorCode,
  message: string,
): void {
  if (!isFull(ctx)) ctx.errors.push({ path, code, message });
}

/** Escapes one JSON Pointer reference token (RFC 6901 section 3). */
export function escapePointerToken(token: string): string {
  return token.replace(/~/g, "~0").replace(/\//g, "~1");
}

/** Appends a property name or array index to a JSON Pointer. */
export function childPath(parent: string, token: string | number): string {
  const text = typeof token === "number" ? String(token) : escapePointerToken(token);
  return `${parent}/${text}`;
}

/** True for a non-null, non-array object. */
export function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * True when the Secret_Redactor leaves `text` unchanged. `path` supplies the
 * Env_File context for file content (code lines of a scene with a `path`).
 */
export function isRedactionStable(text: string, path?: string): boolean {
  const result = redactSecrets(text, path === undefined ? undefined : { path });
  return result.ok && result.text === text;
}

/**
 * Reads the own enumerable data property `key` of `obj` without invoking
 * getters. Returns `undefined` when the property is absent (or `undefined`)
 * and reports `missing-field` when `required`. An accessor property is
 * reported as `wrong-type` and also yields `undefined`.
 */
export function readField(
  ctx: ValidationContext,
  obj: object,
  key: string,
  path: string,
  required: boolean,
): unknown {
  const desc = Object.getOwnPropertyDescriptor(obj, key);
  if (desc !== undefined && desc.enumerable === true && !("value" in desc)) {
    report(ctx, path, "wrong-type", "Accessor properties are not allowed.");
    return undefined;
  }
  const value = desc !== undefined && desc.enumerable === true ? desc.value : undefined;
  if (value === undefined && required) {
    report(ctx, path, "missing-field", "Required field is missing.");
  }
  return value;
}

/** Reports `unredacted-secret` at `path` when `text` is not redaction-stable. */
export function checkSecret(
  ctx: ValidationContext,
  text: string,
  path: string,
  envPath?: string,
): void {
  if (!isRedactionStable(text, envPath)) {
    report(
      ctx,
      path,
      "unredacted-secret",
      "String contains an unredacted secret; the value is omitted from this message.",
    );
  }
}

/** Checks that `value` is a string and is redaction-stable; returns it or `undefined`. */
export function asString(
  ctx: ValidationContext,
  value: unknown,
  path: string,
  envPath?: string,
): string | undefined {
  if (typeof value !== "string") {
    report(ctx, path, "wrong-type", "Expected a string.");
    return undefined;
  }
  checkSecret(ctx, value, path, envPath);
  return value;
}

/** Checks that `value` is one of `allowed`, reporting `code` for other strings. */
export function asEnum<T extends string>(
  ctx: ValidationContext,
  value: unknown,
  path: string,
  allowed: readonly T[],
  code: ValidationErrorCode,
): T | undefined {
  const text = asString(ctx, value, path);
  if (text === undefined) return undefined;
  const found = allowed.find((item) => item === text);
  if (found === undefined) report(ctx, path, code, "Value is not one of the allowed values.");
  return found;
}

/** Checks that `value` is a safe integer `>= min`, reporting `code` otherwise. */
export function asInteger(
  ctx: ValidationContext,
  value: unknown,
  path: string,
  min: number,
  code: ValidationErrorCode,
): number | undefined {
  if (typeof value !== "number") {
    report(ctx, path, "wrong-type", "Expected a number.");
    return undefined;
  }
  if (!Number.isSafeInteger(value) || value < min) {
    report(ctx, path, code, `Expected an integer of at least ${min}.`);
    return undefined;
  }
  return value;
}

/** Returns the elements of an array `value` (holes as `undefined`), or reports `wrong-type`. */
export function asArray(
  ctx: ValidationContext,
  value: unknown,
  path: string,
): readonly unknown[] | undefined {
  if (!Array.isArray(value)) {
    report(ctx, path, "wrong-type", "Expected an array.");
    return undefined;
  }
  return value;
}

/**
 * Reports every own enumerable key of `obj` outside `known`, in input order.
 * A key that is not redaction-stable is reported as `unredacted-secret` at
 * the object's path, so the key never appears in a path or message.
 */
export function reportUnknownKeys(
  ctx: ValidationContext,
  obj: object,
  path: string,
  known: readonly string[],
): void {
  for (const key of Object.keys(obj)) {
    if (isFull(ctx)) return;
    if (known.includes(key)) continue;
    if (!isRedactionStable(key)) {
      report(
        ctx,
        path,
        "unredacted-secret",
        "An object key contains an unredacted secret; the key is omitted from this error.",
      );
    } else {
      report(ctx, childPath(path, key), "unknown-field", "Field is not part of the ReelFeedManifest schema.");
    }
  }
}
