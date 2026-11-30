/**
 * Secret_Redactor orchestration (Requirements 3, 4, 5).
 *
 * `redactSecrets` applies the category steps in the fixed order of
 * Requirement 5.4: PEM_Block → Connection_String_Password → Env_Assignment →
 * Bearer_Credential → Token_Pattern.
 *
 * - PEM runs first, so no line inside a private key block is ever examined
 *   by a later rule, and an Unterminated_PEM_Block fails the whole call
 *   closed with no text in the result (Requirement 5.2).
 * - Connection strings run before env assignments, so a password inside a
 *   connection string is masked on its own and the URL stays readable.
 *
 * Every step is a pure, total function over strings, so `redactSecrets`
 * never throws (Requirement 1.7) and returns equal output for equal input
 * (Requirement 1.6).
 */
import { redactPemBlocks } from "./pem.js";
import { redactConnectionPasswords } from "./connection.js";
import { redactEnvAssignments } from "./env.js";
import { redactBearerCredentials } from "./bearer.js";
import { redactTokens } from "./token.js";
import type { UNTERMINATED_PEM_BLOCK } from "./patterns.js";

/** Options for `redactSecrets`. */
export interface RedactOptions {
  /** File path of the text; an Env_File path masks every Env_Assignment value. */
  path?: string;
}

/** Redaction_Result: the redacted text, or a failure reason with no text. */
export type RedactionResult =
  | { ok: true; text: string }
  | { ok: false; reason: typeof UNTERMINATED_PEM_BLOCK };

/** Masks every Secret in `text`, failing closed on an Unterminated_PEM_Block. */
export function redactSecrets(
  text: string,
  options?: RedactOptions,
): RedactionResult {
  const pem = redactPemBlocks(text);
  if (!pem.ok) return { ok: false, reason: pem.reason };
  const path = options?.path;
  let out = pem.text;
  out = redactConnectionPasswords(out);
  out = redactEnvAssignments(out, path);
  out = redactBearerCredentials(out);
  out = redactTokens(out);
  return { ok: true, text: out };
}
