/**
 * Token_Pattern redaction (Requirement 4.4).
 *
 * Each provider token (`sk-`, `ghp_`, `github_pat_`, `AKIA`, `AIza`,
 * `xoxb-`) is replaced as a whole, prefix included, by the Redaction_Mask.
 * A match is extended over directly following word characters (see
 * `TOKEN_SOURCE` in `patterns.ts`), so the character after a mask is always
 * a non-word character or the end of text, exactly as before masking. That
 * keeps every Token/Bearer boundary unchanged and makes the step idempotent:
 * the mask itself starts with `[`, which no token shape accepts.
 */
import { REDACTION_MASK, TOKEN_RE } from "./patterns.js";

/** Masks every Token_Pattern match in `text`. */
export function redactTokens(text: string): string {
  return text.replace(TOKEN_RE, (): string => REDACTION_MASK);
}
