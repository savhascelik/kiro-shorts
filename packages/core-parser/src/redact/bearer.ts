/**
 * Bearer_Credential redaction (Requirements 4.2, 4.3).
 *
 * The token of a Bearer_Credential is replaced with the Redaction_Mask when
 * it is 16 or more characters long, or at any length when the credential is
 * on an Authorization_Line (the text `authorization`, case-insensitive,
 * appears earlier on the same line). The word `Bearer` keeps its casing and
 * the following spaces or tabs are kept.
 *
 * The scan is a manual `exec` loop rather than `replace`: when a short token
 * is left alone, scanning resumes right after the word `bearer`, so a
 * credential that starts inside that token (`Bearer bearer <long>`) is still
 * found. `[` is not a token character, so `Bearer [REDACTED]` never matches
 * again (idempotence). No pattern admits a line break.
 */
import {
  AUTHORIZATION_TEXT,
  BEARER_MIN_TOKEN_LENGTH,
  BEARER_RE,
  REDACTION_MASK,
} from "./patterns.js";

/** True when `authorization` appears on the same line before `index`. */
function onAuthorizationLine(text: string, index: number): boolean {
  const lineStart = Math.max(
    text.lastIndexOf("\n", index - 1),
    text.lastIndexOf("\r", index - 1),
  ) + 1;
  return text
    .slice(lineStart, index)
    .toLowerCase()
    .includes(AUTHORIZATION_TEXT);
}

/** Masks Bearer_Credential tokens in `text`. */
export function redactBearerCredentials(text: string): string {
  const re = BEARER_RE;
  let out = "";
  let copied = 0;
  re.lastIndex = 0;
  for (;;) {
    const m = re.exec(text);
    if (m === null) break;
    const keyword = m[1] ?? "";
    const space = m[2] ?? "";
    const token = m[3] ?? "";
    const mask =
      token.length >= BEARER_MIN_TOKEN_LENGTH ||
      onAuthorizationLine(text, m.index);
    if (mask) {
      out += text.slice(copied, m.index) + keyword + space + REDACTION_MASK;
      copied = m.index + m[0].length;
      re.lastIndex = copied;
    } else {
      // Resume just after the keyword so overlapping credentials are seen.
      re.lastIndex = m.index + keyword.length;
    }
  }
  re.lastIndex = 0;
  return copied === 0 ? text : out + text.slice(copied);
}
