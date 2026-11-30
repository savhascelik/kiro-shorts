import { describe, it, expect } from "vitest";
import { decodeBase64, encodeBase64 } from "../../src/util/base64";
import { decodeUtf8, encodeUtf8 } from "../../src/util/utf8";

// Unit tests for base64 and UTF-8 codec edge cases.
// Validates: Requirements 19.7
describe("decodeBase64", () => {
  describe("padding variants", () => {
    it("decodes input with no padding", () => {
      expect(decodeBase64("TWFu")).toEqual({ ok: true, bytes: [77, 97, 110] });
    });

    it("decodes input with one trailing =", () => {
      expect(decodeBase64("TWE=")).toEqual({ ok: true, bytes: [77, 97] });
    });

    it("decodes input with two trailing =", () => {
      expect(decodeBase64("TQ==")).toEqual({ ok: true, bytes: [77] });
    });

    it("decodes the empty string to zero bytes", () => {
      expect(decodeBase64("")).toEqual({ ok: true, bytes: [] });
    });

    it("rejects three trailing =", () => {
      expect(decodeBase64("T===")).toEqual({ ok: false });
    });

    it("rejects a group made only of =", () => {
      expect(decodeBase64("====")).toEqual({ ok: false });
    });

    it("rejects unpadded input whose length is not a multiple of 4", () => {
      expect(decodeBase64("TQ")).toEqual({ ok: false });
      expect(decodeBase64("TWE")).toEqual({ ok: false });
      expect(decodeBase64("TWFuT")).toEqual({ ok: false });
    });

    it("rejects padding that does not complete a 4-character group", () => {
      expect(decodeBase64("TQ=")).toEqual({ ok: false });
    });

    it("accepts non-canonical leftover bits", () => {
      // "QR==" carries non-zero bits after the first byte; they are dropped.
      expect(decodeBase64("QR==")).toEqual({ ok: true, bytes: [65] });
    });
  });

  describe("interior =", () => {
    it("rejects = inside a group", () => {
      expect(decodeBase64("TW=u")).toEqual({ ok: false });
      expect(decodeBase64("T=Fu")).toEqual({ ok: false });
    });

    it("rejects a padded group followed by more data", () => {
      expect(decodeBase64("TQ==TWFu")).toEqual({ ok: false });
      expect(decodeBase64("TWE=TWFu")).toEqual({ ok: false });
    });
  });

  describe("non-alphabet characters", () => {
    it("rejects URL-safe alphabet characters", () => {
      expect(decodeBase64("ab-_")).toEqual({ ok: false });
    });

    it("rejects punctuation and non-ASCII characters", () => {
      expect(decodeBase64("TW*u")).toEqual({ ok: false });
      expect(decodeBase64("TWé=")).toEqual({ ok: false });
    });

    it("rejects non-ASCII whitespace", () => {
      // U+00A0 NO-BREAK SPACE is not ASCII whitespace.
      expect(decodeBase64("TW\u00a0Fu")).toEqual({ ok: false });
    });

    it("rejects a NUL character", () => {
      expect(decodeBase64("TW\u0000Fu")).toEqual({ ok: false });
    });
  });

  describe("whitespace and line breaks", () => {
    it("ignores LF and CRLF line breaks between groups", () => {
      expect(decodeBase64("TWFu\nTWFu\r\nTQ==\n")).toEqual({
        ok: true,
        bytes: [77, 97, 110, 77, 97, 110, 77],
      });
    });

    it("ignores spaces, tabs, VT, and FF anywhere, including inside padding", () => {
      expect(decodeBase64(" T\tW\vE\f= ")).toEqual({ ok: true, bytes: [77, 97] });
      expect(decodeBase64("TQ=\n=")).toEqual({ ok: true, bytes: [77] });
    });

    it("decodes whitespace-only input to zero bytes", () => {
      expect(decodeBase64(" \r\n\t")).toEqual({ ok: true, bytes: [] });
    });

    it("decodes a 60-column wrapped payload like GitHub returns", () => {
      const bytes = Array.from({ length: 100 }, (_, i) => (i * 37) & 0xff);
      const encoded = encodeBase64(bytes);
      const wrapped = (encoded.match(/.{1,60}/g) ?? []).join("\n") + "\n";
      expect(decodeBase64(wrapped)).toEqual({ ok: true, bytes });
    });
  });

  it("decodes all 64 alphabet characters", () => {
    const text =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const result = decodeBase64(text);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.bytes).toHaveLength(48);
      expect(encodeBase64(result.bytes)).toBe(text);
    }
  });
});

describe("encodeBase64", () => {
  it("pads according to the byte count modulo 3", () => {
    expect(encodeBase64([])).toBe("");
    expect(encodeBase64([77])).toBe("TQ==");
    expect(encodeBase64([77, 97])).toBe("TWE=");
    expect(encodeBase64([77, 97, 110])).toBe("TWFu");
  });
});

describe("decodeUtf8", () => {
  it("decodes 1-, 2-, 3-, and 4-byte sequences", () => {
    expect(
      decodeUtf8([0x41, 0xc3, 0xa9, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x98, 0x80]),
    ).toEqual({ ok: true, text: "Aé€😀" });
  });

  it("decodes boundary code points", () => {
    expect(decodeUtf8([0x00])).toEqual({ ok: true, text: "\u0000" });
    expect(decodeUtf8([0x7f])).toEqual({ ok: true, text: "\u007f" });
    expect(decodeUtf8([0xc2, 0x80])).toEqual({ ok: true, text: "\u0080" });
    expect(decodeUtf8([0xe0, 0xa0, 0x80])).toEqual({ ok: true, text: "\u0800" });
    expect(decodeUtf8([0xed, 0x9f, 0xbf])).toEqual({ ok: true, text: "\ud7ff" });
    expect(decodeUtf8([0xee, 0x80, 0x80])).toEqual({ ok: true, text: "\ue000" });
    expect(decodeUtf8([0xf0, 0x90, 0x80, 0x80])).toEqual({
      ok: true,
      text: "\u{10000}",
    });
    expect(decodeUtf8([0xf4, 0x8f, 0xbf, 0xbf])).toEqual({
      ok: true,
      text: "\u{10ffff}",
    });
  });

  it("decodes an empty byte array to the empty string", () => {
    expect(decodeUtf8([])).toEqual({ ok: true, text: "" });
  });

  describe("overlong sequences", () => {
    it("rejects overlong 2-byte encodings", () => {
      // U+002F "/" and U+0000 encoded in two bytes.
      expect(decodeUtf8([0xc0, 0xaf])).toEqual({ ok: false });
      expect(decodeUtf8([0xc0, 0x80])).toEqual({ ok: false });
      expect(decodeUtf8([0xc1, 0xbf])).toEqual({ ok: false });
    });

    it("rejects overlong 3-byte encodings", () => {
      expect(decodeUtf8([0xe0, 0x80, 0xaf])).toEqual({ ok: false });
      expect(decodeUtf8([0xe0, 0x9f, 0xbf])).toEqual({ ok: false });
    });

    it("rejects overlong 4-byte encodings", () => {
      expect(decodeUtf8([0xf0, 0x80, 0x80, 0xaf])).toEqual({ ok: false });
      expect(decodeUtf8([0xf0, 0x8f, 0xbf, 0xbf])).toEqual({ ok: false });
    });
  });

  describe("surrogates", () => {
    it("rejects encoded high and low surrogates", () => {
      expect(decodeUtf8([0xed, 0xa0, 0x80])).toEqual({ ok: false }); // U+D800
      expect(decodeUtf8([0xed, 0xaf, 0xbf])).toEqual({ ok: false }); // U+DBFF
      expect(decodeUtf8([0xed, 0xb0, 0x80])).toEqual({ ok: false }); // U+DC00
      expect(decodeUtf8([0xed, 0xbf, 0xbf])).toEqual({ ok: false }); // U+DFFF
    });

    it("rejects a CESU-8 style surrogate pair", () => {
      // U+1F600 written as two 3-byte surrogate halves.
      expect(
        decodeUtf8([0xed, 0xa0, 0xbd, 0xed, 0xb8, 0x80]),
      ).toEqual({ ok: false });
    });
  });

  it("rejects code points above U+10FFFF", () => {
    expect(decodeUtf8([0xf4, 0x90, 0x80, 0x80])).toEqual({ ok: false });
    expect(decodeUtf8([0xf7, 0xbf, 0xbf, 0xbf])).toEqual({ ok: false });
  });

  it("rejects lead bytes that cannot start a sequence", () => {
    expect(decodeUtf8([0xf8, 0x88, 0x80, 0x80, 0x80])).toEqual({ ok: false });
    expect(decodeUtf8([0xfe])).toEqual({ ok: false });
    expect(decodeUtf8([0xff])).toEqual({ ok: false });
  });

  it("rejects stray continuation bytes", () => {
    expect(decodeUtf8([0x80])).toEqual({ ok: false });
    expect(decodeUtf8([0x41, 0xbf, 0x42])).toEqual({ ok: false });
    expect(decodeUtf8([0xc3, 0xa9, 0xa9])).toEqual({ ok: false });
  });

  it("rejects missing continuation bytes", () => {
    expect(decodeUtf8([0xc3, 0x41])).toEqual({ ok: false });
    expect(decodeUtf8([0xe2, 0x82, 0x41])).toEqual({ ok: false });
  });

  it("rejects truncated sequences at the end of input", () => {
    expect(decodeUtf8([0xc3])).toEqual({ ok: false });
    expect(decodeUtf8([0xe2, 0x82])).toEqual({ ok: false });
    expect(decodeUtf8([0x41, 0xf0, 0x9f, 0x98])).toEqual({ ok: false });
  });

  it("rejects elements that are not bytes", () => {
    expect(decodeUtf8([256])).toEqual({ ok: false });
    expect(decodeUtf8([-1])).toEqual({ ok: false });
    expect(decodeUtf8([65.5])).toEqual({ ok: false });
    expect(decodeUtf8([Number.NaN])).toEqual({ ok: false });
    expect(decodeUtf8([0xc3, 0x1a9])).toEqual({ ok: false });
  });
});

describe("encodeUtf8", () => {
  it("encodes 1-, 2-, 3-, and 4-byte code points", () => {
    expect(encodeUtf8("Aé€😀")).toEqual([
      0x41, 0xc3, 0xa9, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x98, 0x80,
    ]);
  });

  it("encodes a lone high surrogate as U+FFFD", () => {
    expect(encodeUtf8("\ud800")).toEqual([0xef, 0xbf, 0xbd]);
    expect(encodeUtf8("a\ud83db")).toEqual([0x61, 0xef, 0xbf, 0xbd, 0x62]);
  });

  it("encodes a lone low surrogate as U+FFFD", () => {
    expect(encodeUtf8("\udfff")).toEqual([0xef, 0xbf, 0xbd]);
  });

  it("encodes reversed surrogate halves as two U+FFFD", () => {
    expect(encodeUtf8("\ude00\ud83d")).toEqual([
      0xef, 0xbf, 0xbd, 0xef, 0xbf, 0xbd,
    ]);
  });

  it("produces bytes that decode back to the replacement character", () => {
    expect(decodeUtf8(encodeUtf8("x\udc00y"))).toEqual({
      ok: true,
      text: "x\ufffdy",
    });
  });
});
