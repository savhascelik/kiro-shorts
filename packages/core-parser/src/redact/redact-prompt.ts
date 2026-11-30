/**
 * Secret redaction for free-form prose, such as a chat prompt.
 *
 * `redactSecrets` masks an Env_Assignment only at the start of a line, so a
 * sentence like `set API_KEY=abc123` would keep its value. `redactPrompt`
 * runs `redactSecrets` first (and fails closed exactly like it), then applies
 * the Env_Assignment step to every inline `NAME=value` word: a `NAME` not
 * preceded by a word character, and a value that runs to the next whitespace
 * or quote character. Only Sensitive_Names are masked, as for any non-env
 * path. Re-running on its output is a no-op.
 */
import { redactEnvAssignments } from "./env.js";
import { redactSecrets, type RedactionResult } from "./redact-secrets.js";
const INLINE_ASSIGNMENT_RE = /(?<![A-Za-z0-9_])[A-Za-z_][A-Za-z0-9_]*=[^\s"'`]+/g;
/** Masks every Secret in prose `text`, including inline `NAME=value` words. */
export function redactPrompt(text: string): RedactionResult {
  const result = redactSecrets(text);
  if (!result.ok) return result;
  const masked = result.text.replace(INLINE_ASSIGNMENT_RE, (word: string) => redactEnvAssignments(word));
  return { ok: true, text: masked };
}
