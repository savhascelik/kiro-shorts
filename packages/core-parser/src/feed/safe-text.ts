/**
 * Text helpers for the Reel_Feed_Builder.
 *
 * Every string the builder emits goes through `safeText`, so no manifest
 * string can trip the validator's `unredacted-secret` check
 * (Requirement 22.10). Inputs are already redacted, but a value can still
 * redact differently on its own than inside its source file: a hook
 * `command` decoded from a JSON string (`export FOO_TOKEN="x"` inside
 * quotes), one code line taken out of a multi-line side, or a raw file path
 * (paths are not redacted by the Redaction_Pipeline).
 */
import { normalizePath } from "../paths/normalize.js";
import { redactSecrets } from "../redact/redact-secrets.js";
import { REDACTION_MASK } from "../redact/patterns.js";
import type { FileDiff } from "../diff/types.js";

/** True when the Secret_Redactor leaves `text` unchanged (validator rule). */
function isStable(text: string, path: string | undefined): boolean {
  const r = redactSecrets(text, path === undefined ? undefined : { path });
  return r.ok && r.text === text;
}

/**
 * Returns `text` redacted so that redacting it again (with the same `path`)
 * changes nothing. A redactor failure, or output that is still not stable,
 * yields the Redaction_Mask, which is always stable.
 *
 * `path` must be the exact string the validator will use: the scene `path`
 * for code lines, and `undefined` for every other field.
 */
export function safeText(text: string, path?: string): string {
  const r = redactSecrets(text, path === undefined ? undefined : { path });
  if (!r.ok) return REDACTION_MASK;
  return isStable(r.text, path) ? r.text : REDACTION_MASK;
}

/** `safeText` with no path, for optional fields. */
export function safeOptional(text: string | undefined): string | undefined {
  return text === undefined ? undefined : safeText(text);
}

/** First line of a commit message, trimmed (`""` for an empty message). */
export function firstLine(message: string): string {
  const lf = message.indexOf("\n");
  const line = lf < 0 ? message : message.slice(0, lf);
  return line.trim();
}

/**
 * The Normalized_Path a File_Diff was redacted under: `oldPath` for a
 * deleted file, `newPath` otherwise (same rule as the Redaction_Pipeline,
 * Requirement 20.2).
 */
export function fileDiffPath(file: FileDiff): string {
  return normalizePath(file.status === "deleted" ? file.oldPath : file.newPath);
}
