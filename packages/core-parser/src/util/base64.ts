/**
 * Hand-written base64 codec (Requirement 19.6, 19.7).
 *
 * Host and `node:` codecs are off-limits in `src/` (Requirement 1.4), so
 * decoding is done from first principles over `string` and `number[]`.
 */

/** Outcome of `decodeBase64`: the decoded bytes, or a bare failure. */
export type Base64DecodeResult =
  | { readonly ok: true; readonly bytes: number[] }
  | { readonly ok: false };

const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const PAD = "=";

/** 6-bit value for a base64 alphabet character, or `-1` when not in the alphabet. */
function sextetOf(char: string): number {
  return ALPHABET.indexOf(char);
}

/** ASCII whitespace and line breaks: space, tab, LF, VT, FF, CR. */
function isAsciiWhitespace(char: string): boolean {
  return (
    char === " " ||
    char === "\t" ||
    char === "\n" ||
    char === "\v" ||
    char === "\f" ||
    char === "\r"
  );
}

/**
 * Decode base64 text into bytes.
 *
 * ASCII whitespace and line breaks anywhere in the input are ignored (GitHub
 * wraps contents at 60 columns). The remaining characters must be from
 * `[A-Za-z0-9+/]` followed by at most two `=`, and the total length must be
 * a multiple of 4. Interior `=`, unknown characters, or a bad length yield
 * `{ ok: false }`. Never throws.
 */
export function decodeBase64(text: string): Base64DecodeResult {
  const chars: string[] = [];
  for (const char of text) {
    if (!isAsciiWhitespace(char)) {
      chars.push(char);
    }
  }
  if (chars.length % 4 !== 0) {
    return { ok: false };
  }

  // Count trailing padding; anything beyond two `=` is invalid.
  let padding = 0;
  while (padding < chars.length && chars[chars.length - 1 - padding] === PAD) {
    padding += 1;
  }
  if (padding > 2) {
    return { ok: false };
  }

  const dataLength = chars.length - padding;
  const sextets: number[] = [];
  for (let i = 0; i < dataLength; i += 1) {
    // `?? PAD` keeps the type a plain string; PAD maps to -1 and fails below.
    const value = sextetOf(chars[i] ?? PAD);
    if (value < 0) {
      return { ok: false };
    }
    sextets.push(value);
  }

  const bytes: number[] = [];
  for (let i = 0; i < sextets.length; i += 4) {
    const a = sextets[i] ?? 0;
    const b = sextets[i + 1] ?? 0;
    const c = sextets[i + 2] ?? 0;
    const d = sextets[i + 3] ?? 0;
    const remaining = sextets.length - i;
    bytes.push(((a << 2) | (b >> 4)) & 0xff);
    if (remaining >= 3) {
      bytes.push(((b << 4) | (c >> 2)) & 0xff);
    }
    if (remaining >= 4) {
      bytes.push(((c << 6) | d) & 0xff);
    }
  }
  return { ok: true, bytes };
}

/**
 * Encode bytes as padded base64 with no line breaks.
 *
 * Exported as a test helper for round-trip tests. Each element is masked to
 * its low 8 bits.
 */
export function encodeBase64(bytes: readonly number[]): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const remaining = bytes.length - i;
    const b0 = (bytes[i] ?? 0) & 0xff;
    const b1 = (bytes[i + 1] ?? 0) & 0xff;
    const b2 = (bytes[i + 2] ?? 0) & 0xff;
    out += ALPHABET.charAt(b0 >> 2);
    out += ALPHABET.charAt(((b0 & 0x03) << 4) | (b1 >> 4));
    out +=
      remaining >= 2 ? ALPHABET.charAt(((b1 & 0x0f) << 2) | (b2 >> 6)) : PAD;
    out += remaining >= 3 ? ALPHABET.charAt(b2 & 0x3f) : PAD;
  }
  return out;
}
