/**
 * Safe readers for untyped GitHub REST payloads (Requirement 19.8).
 *
 * Payloads arrive as `unknown` (parsed JSON from the caller). Every read goes
 * through `own`, which looks only at own data properties via
 * `Object.getOwnPropertyDescriptor`: inherited properties (including
 * `Object.prototype` members) are never consulted and accessor properties
 * are never invoked, so no read can throw or run caller code.
 *
 * Missing or mistyped required fields become `invalid-github-payload`
 * Parse_Issues whose `path` is the RFC 6901 JSON Pointer of the field
 * (`""` for the payload root). Pointer tokens here are fixed ASCII keys and
 * array indices, which never need `~0`/`~1` escaping.
 */

import type { ParseIssue } from "../util/result.js";

/** A non-null, non-array object. */
export type PayloadRecord = Record<string, unknown>;

/** True for a non-null object that is not an array. */
export function isRecord(value: unknown): value is PayloadRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Own data property `key` of `value`, or `undefined` (never invokes getters). */
export function own(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  if (descriptor === undefined || !("value" in descriptor)) return undefined;
  return descriptor.value as unknown;
}

/**
 * Elements of `value` when it is an array, read as own data properties
 * (holes and accessor elements read as `undefined`); otherwise `null`.
 */
export function ownElements(value: unknown): unknown[] | null {
  if (!Array.isArray(value)) return null;
  const length = own(value, "length");
  if (typeof length !== "number") return null;
  const out: unknown[] = [];
  for (let i = 0; i < length; i++) out.push(own(value, String(i)));
  return out;
}

/** An `invalid-github-payload` issue for the field at JSON Pointer `pointer`. */
export function payloadIssue(pointer: string, expected: string): ParseIssue {
  const where = pointer === "" ? "The payload" : `Field ${pointer}`;
  return {
    code: "invalid-github-payload",
    message: `${where} is missing or is not ${expected}.`,
    path: pointer,
  };
}

/**
 * Own string property `key` of `value`. Pushes an `invalid-github-payload`
 * issue at `pointer` and returns `null` when it is absent or not a string.
 */
export function requireString(
  value: unknown,
  key: string,
  pointer: string,
  issues: ParseIssue[],
): string | null {
  const field = own(value, key);
  if (typeof field === "string") return field;
  issues.push(payloadIssue(pointer, "a string"));
  return null;
}

/**
 * Own object property `key` of `value`. Pushes an `invalid-github-payload`
 * issue at `pointer` and returns `null` when it is absent or not an object.
 */
export function requireRecord(
  value: unknown,
  key: string,
  pointer: string,
  issues: ParseIssue[],
): PayloadRecord | null {
  const field = own(value, key);
  if (isRecord(field)) return field;
  issues.push(payloadIssue(pointer, "an object"));
  return null;
}

/**
 * Own array property `key` of `value`. Pushes an `invalid-github-payload`
 * issue at `pointer` and returns `null` when it is absent or not an array.
 */
export function requireArray(
  value: unknown,
  key: string,
  pointer: string,
  issues: ParseIssue[],
): unknown[] | null {
  const elements = ownElements(own(value, key));
  if (elements !== null) return elements;
  issues.push(payloadIssue(pointer, "an array"));
  return null;
}
