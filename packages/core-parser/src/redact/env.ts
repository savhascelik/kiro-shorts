/**
 * Env_Assignment redaction (Requirement 3).
 *
 * A line `[export ]NAME=value` keeps everything up to and including `=` and
 * has its value (the remainder of the line) replaced by one Redaction_Mask:
 *   - on every Env_Assignment line when the path is an Env_File (3.1),
 *   - on every line whose NAME is a Sensitive_Name, for any path (3.2).
 * Empty or blank values (3.3), blank lines, and `#` comment lines (3.5) are
 * left unchanged. Quoted values and inline comments are part of the value and
 * are masked as a whole (3.4).
 *
 * Line breaks (`\n`, `\r\n`, lone `\r`) are never consumed, so the line
 * count is preserved (Requirement 6.4). Re-running the step on its output is
 * a no-op: a masked value `[REDACTED]` is replaced by `[REDACTED]`.
 */
import { isEnvFile } from "../paths/normalize.js";
import {
  BLANK_VALUE_RE,
  ENV_ASSIGNMENT_RE,
  REDACTION_MASK,
  SENSITIVE_NAME_PARTS,
} from "./patterns.js";

/** True when `name`, compared case-insensitively, is a Sensitive_Name. */
export function isSensitiveName(name: string): boolean {
  const upper = name.toUpperCase();
  return SENSITIVE_NAME_PARTS.some((part) => upper.includes(part));
}

/**
 * Masks Env_Assignment values in `text`. When `path` is an Env_File every
 * non-blank value is masked; otherwise only values of Sensitive_Names are.
 */
export function redactEnvAssignments(text: string, path?: string): string {
  const envFile = path !== undefined && isEnvFile(path);
  return text.replace(
    ENV_ASSIGNMENT_RE,
    (full: string, head: string, name: string, value: string): string => {
      if (BLANK_VALUE_RE.test(value)) return full;
      if (!envFile && !isSensitiveName(name)) return full;
      return head + REDACTION_MASK;
    },
  );
}
