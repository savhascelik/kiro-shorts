/**
 * Shared result and issue types for the core-parser engine.
 *
 * Public functions never throw on malformed input (Requirement 1.7). They
 * return a `Result` value or collect structured `ParseIssue` and
 * `ExclusionRecord` entries instead.
 */

/** Success-or-failure union carrying either a value or a structured error. */
export type Result<T, E> = Ok<T> | Err<E>;

/** Success branch of `Result`. */
export interface Ok<T> {
  readonly ok: true;
  readonly value: T;
}

/** Failure branch of `Result`. */
export interface Err<E> {
  readonly ok: false;
  readonly error: E;
}

/** A structured, non-fatal problem found while parsing input. */
export interface ParseIssue {
  /** Stable machine-readable code, e.g. `malformed-hunk`. */
  code: string;
  /** Human-readable description. */
  message: string;
  /** Normalized_Path of the offending file, when known. */
  path?: string;
  /** 1-based line number in the input text, when known. */
  line?: number;
}

/** The kind of content segment an exclusion applies to. */
export type SegmentKind = "file-diff" | "kiro-file" | "commit-message";

/** Records a content segment that was dropped (for example, fail-closed redaction). */
export interface ExclusionRecord {
  segmentKind: SegmentKind;
  /** Normalized_Path or commit SHA identifying the segment. */
  path: string;
  /** Reason code, e.g. `unterminated-pem-block` or `invalid-encoding`. */
  reason: string;
}

/** Build a success `Result`. */
export function ok<T>(value: T): Ok<T> {
  return { ok: true, value };
}

/** Build a failure `Result`. */
export function err<E>(error: E): Err<E> {
  return { ok: false, error };
}
