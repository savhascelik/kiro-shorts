import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { decodeBase64, encodeBase64 } from "../../src/util/base64.ts";
import { decodeUtf8, encodeUtf8 } from "../../src/util/utf8.ts";

// A single Unicode scalar value: any code point in 0..U+10FFFF except the
// surrogate range, which has no UTF-8 form. Biased toward each UTF-8 width.
const codePointArb = fc
  .oneof(
    fc.integer({ min: 0, max: 0x7f }),
    fc.integer({ min: 0x80, max: 0x7ff }),
    fc.integer({ min: 0x800, max: 0xffff }),
    fc.integer({ min: 0x10000, max: 0x10ffff }),
  )
  .filter((cp) => cp < 0xd800 || cp > 0xdfff)
  .map((cp) => String.fromCodePoint(cp));

const textArb = fc.string({ unit: codePointArb, maxLength: 40 });

// Characters that are neither base64 alphabet, padding, nor ASCII whitespace.
const nonBase64CharArb = fc.constantFrom("!", "-", "_", ".", "*", "\u00e9", "\u{1F600}");

describe("base64 + UTF-8 codecs (property)", () => {
  // Feature: core-parser-engine, Property 15: Base64 and UTF-8 decoding round-trip
  // **Validates: Requirements 19.6**
  it("decodeUtf8(decodeBase64(encodeBase64(encodeUtf8(s)))) reproduces s", () => {
    fc.assert(
      fc.property(textArb, (s) => {
        const encoded = encodeBase64(encodeUtf8(s));
        const bytes = decodeBase64(encoded);
        expect(bytes.ok).toBe(true);
        if (!bytes.ok) return;
        const text = decodeUtf8(bytes.bytes);
        expect(text).toEqual({ ok: true, text: s });
      }),
      { numRuns: 100 },
    );
  });

  // Feature: core-parser-engine, Property 15: Base64 and UTF-8 decoding round-trip
  // **Validates: Requirements 19.6**
  it("rejects base64 containing a character outside the alphabet", () => {
    fc.assert(
      fc.property(
        textArb,
        nonBase64CharArb,
        fc.nat(),
        (s, bad, position) => {
          const encoded = encodeBase64(encodeUtf8(s));
          // Replace one character when possible so the length stays a
          // multiple of 4; otherwise (empty input) the bad char is the input.
          let corrupted = bad;
          if (encoded.length > 0) {
            const at = position % encoded.length;
            corrupted = encoded.slice(0, at) + bad + encoded.slice(at + 1);
          }
          expect(decodeBase64(corrupted)).toEqual({ ok: false });
        },
      ),
      { numRuns: 100 },
    );
  });

  // Feature: core-parser-engine, Property 15: Base64 and UTF-8 decoding round-trip
  // **Validates: Requirements 19.6**
  it("rejects UTF-8 with a truncated multi-byte sequence or a stray continuation byte", () => {
    // Text ending in a multi-byte code point, so dropping its last byte truncates it.
    const multiByteTailArb = fc
      .tuple(textArb, codePointArb.filter((c) => c.codePointAt(0)! >= 0x80))
      .map(([prefix, tail]) => prefix + tail);
    const continuationArb = fc.integer({ min: 0x80, max: 0xbf });

    fc.assert(
      fc.property(multiByteTailArb, continuationArb, textArb, (s, cont, prefix) => {
        const bytes = encodeUtf8(s);
        expect(decodeUtf8(bytes.slice(0, -1))).toEqual({ ok: false });

        // A continuation byte cannot start a sequence.
        expect(decodeUtf8([...encodeUtf8(prefix), cont])).toEqual({ ok: false });

        // Invalid UTF-8 survives base64 transport and is still rejected.
        const viaBase64 = decodeBase64(encodeBase64(bytes.slice(0, -1)));
        expect(viaBase64.ok).toBe(true);
        if (!viaBase64.ok) return;
        expect(decodeUtf8(viaBase64.bytes)).toEqual({ ok: false });
      }),
      { numRuns: 100 },
    );
  });
});
