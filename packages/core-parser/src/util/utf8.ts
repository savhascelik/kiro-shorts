/**
 * Hand-written UTF-8 codec (Requirement 19.6, 19.7).
 *
 * Host and `node:` codecs are off-limits in `src/` (Requirement 1.4), so the
 * decoder validates byte structure itself and builds the string with
 * `String.fromCodePoint`.
 */

/** Outcome of `decodeUtf8`: the decoded text, or a bare failure. */
export type Utf8DecodeResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false };

const MAX_CODE_POINT = 0x10ffff;
const SURROGATE_MIN = 0xd800;
const SURROGATE_MAX = 0xdfff;
const REPLACEMENT_CHARACTER = 0xfffd;

/** True when `value` is an integer byte in `0..255`. */
function isByte(value: number | undefined): value is number {
  return (
    value !== undefined && Number.isInteger(value) && value >= 0 && value <= 255
  );
}

/** True when `value` is a continuation byte `10xxxxxx`. */
function isContinuation(value: number | undefined): value is number {
  return isByte(value) && (value & 0xc0) === 0x80;
}

/**
 * Sequence length and leading payload bits for a leading byte, or `null`
 * when the byte cannot start a sequence (a continuation byte or `0xF8+`).
 */
function leadInfo(
  lead: number,
): { length: number; bits: number; min: number } | null {
  if (lead < 0x80) {
    return { length: 1, bits: lead, min: 0 };
  }
  if ((lead & 0xe0) === 0xc0) {
    return { length: 2, bits: lead & 0x1f, min: 0x80 };
  }
  if ((lead & 0xf0) === 0xe0) {
    return { length: 3, bits: lead & 0x0f, min: 0x800 };
  }
  if ((lead & 0xf8) === 0xf0) {
    return { length: 4, bits: lead & 0x07, min: 0x10000 };
  }
  return null;
}

/**
 * Decode UTF-8 bytes into a string.
 *
 * Accepts well-formed 1–4 byte sequences only. Rejects non-byte elements,
 * stray or missing continuation bytes, truncated sequences, overlong
 * encodings, surrogate code points (`U+D800`–`U+DFFF`), and code points
 * above `U+10FFFF` by returning `{ ok: false }`. Never throws.
 */
export function decodeUtf8(bytes: readonly number[]): Utf8DecodeResult {
  const parts: string[] = [];
  let i = 0;
  while (i < bytes.length) {
    const lead = bytes[i];
    if (!isByte(lead)) {
      return { ok: false };
    }
    const info = leadInfo(lead);
    if (info === null) {
      return { ok: false };
    }
    let codePoint = info.bits;
    for (let k = 1; k < info.length; k += 1) {
      const next = bytes[i + k];
      if (!isContinuation(next)) {
        return { ok: false };
      }
      codePoint = (codePoint << 6) | (next & 0x3f);
    }
    if (
      codePoint < info.min ||
      codePoint > MAX_CODE_POINT ||
      (codePoint >= SURROGATE_MIN && codePoint <= SURROGATE_MAX)
    ) {
      return { ok: false };
    }
    parts.push(String.fromCodePoint(codePoint));
    i += info.length;
  }
  return { ok: true, text: parts.join("") };
}

/**
 * Encode a string as UTF-8 bytes.
 *
 * Exported as a test helper for round-trip tests. Lone surrogates, which have
 * no UTF-8 form, are encoded as `U+FFFD`.
 */
export function encodeUtf8(text: string): number[] {
  const bytes: number[] = [];
  for (const char of text) {
    let codePoint = char.codePointAt(0) ?? REPLACEMENT_CHARACTER;
    if (codePoint >= SURROGATE_MIN && codePoint <= SURROGATE_MAX) {
      codePoint = REPLACEMENT_CHARACTER;
    }
    if (codePoint < 0x80) {
      bytes.push(codePoint);
    } else if (codePoint < 0x800) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint < 0x10000) {
      bytes.push(
        0xe0 | (codePoint >> 12),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    }
  }
  return bytes;
}
