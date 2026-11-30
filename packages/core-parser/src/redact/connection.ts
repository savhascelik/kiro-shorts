/**
 * Connection_String_Password redaction (Requirement 4.1).
 *
 * In `scheme://user:password@host...` only the password is replaced with the
 * Redaction_Mask; scheme, user, host, port, and path stay unchanged
 * (`postgres://app:hunter2@db:5432/app` → `postgres://app:[REDACTED]@db:5432/app`).
 *
 * The password class `[^\s/@]` contains every mask character, so an already
 * masked password matches again and is replaced by the identical mask: the
 * step is idempotent. No character class admits a line break, so the line
 * count is preserved.
 */
import { CONNECTION_RE, REDACTION_MASK } from "./patterns.js";

/** Masks every Connection_String_Password in `text`. */
export function redactConnectionPasswords(text: string): string {
  return text.replace(
    CONNECTION_RE,
    (_full: string, head: string): string => head + REDACTION_MASK + "@",
  );
}
