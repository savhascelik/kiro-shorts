/**
 * C-style quoted path decoding (Requirement 7.7).
 *
 * Git wraps paths containing special or non-ASCII characters in double
 * quotes and escapes them: `\\`, `\"`, `\t`, `\n` (plus `\a \b \f \r \v`),
 * and raw bytes as three-digit octal `\NNN`. Consecutive octal bytes are
 * collected and decoded together as UTF-8 via `decodeUtf8`.
 */

import { decodeUtf8 } from "../util/utf8.js";

/** Single-character escapes and the characters they stand for. */
const SIMPLE_ESCAPES: Readonly<Record<string, string>> = {
  "\\": "\\",
  '"': '"',
  t: "\t",
  n: "\n",
  a: "\x07",
  b: "\b",
  f: "\f",
  r: "\r",
  v: "\v",
};

/** True when `ch` is an octal digit `0`–`7`. */
function isOctalDigit(ch: string): boolean {
  return ch.length === 1 && ch >= "0" && ch <= "7";
}

/** True when `raw` is wrapped in double quotes (length >= 2). */
export function isQuotedPath(raw: string): boolean {
  return raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"');
}

/**
 * Decode the body of a C-style quoted string (without the surrounding
 * quotes). Returns `null` for an unknown escape, a dangling backslash, an
 * unescaped `"`, an octal value above 255, or octal bytes that are not
 * well-formed UTF-8. Never throws.
 */
export function decodeQuotedBody(body: string): string | null {
  let out = "";
  let bytes: number[] = [];
  const flush = (): boolean => {
    if (bytes.length === 0) return true;
    const decoded = decodeUtf8(bytes);
    bytes = [];
    if (!decoded.ok) return false;
    out += decoded.text;
    return true;
  };
  let i = 0;
  while (i < body.length) {
    const ch = body.charAt(i);
    if (ch === '"') return null;
    if (ch !== "\\") {
      if (!flush()) return null;
      out += ch;
      i += 1;
      continue;
    }
    const next = body.charAt(i + 1);
    if (isOctalDigit(next)) {
      const d2 = body.charAt(i + 2);
      const d3 = body.charAt(i + 3);
      if (!isOctalDigit(d2) || !isOctalDigit(d3)) return null;
      const value = Number.parseInt(next + d2 + d3, 8);
      if (value > 255) return null;
      bytes.push(value);
      i += 4;
      continue;
    }
    const simple = SIMPLE_ESCAPES[next];
    if (simple === undefined) return null;
    if (!flush()) return null;
    out += simple;
    i += 2;
  }
  return flush() ? out : null;
}

/**
 * Decode a path that may be C-style quoted (Requirement 7.7).
 *
 * - Unquoted input is returned unchanged.
 * - Quoted input (`"..."`) is returned with its quotes removed and escapes
 *   decoded.
 * - Malformed quoted input (see `decodeQuotedBody`) is returned unchanged,
 *   so callers always get a usable string. Never throws.
 */
export function unquotePath(raw: string): string {
  if (!isQuotedPath(raw)) return raw;
  const decoded = decodeQuotedBody(raw.slice(1, -1));
  return decoded ?? raw;
}
