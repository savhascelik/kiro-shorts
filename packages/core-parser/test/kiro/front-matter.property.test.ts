import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { parseFrontMatter, printFrontMatter } from "../../src/kiro/front-matter";
import type { FrontMatter, FrontMatterValue } from "../../src/kiro/front-matter";

/** Keys in the valid domain `[A-Za-z_][A-Za-z0-9_-]*`, plus prototype-ish names. */
const keyArb: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom("__proto__", "constructor", "toString", "hasOwnProperty", "inclusion", "fileMatchPattern", "a", "_"),
  fc
    .tuple(
      fc.constantFrom(..."abcxyzABCXYZ_".split("")),
      fc.string({ unit: fc.constantFrom(..."abzAZ09_-".split("")), maxLength: 12 }),
    )
    .map(([head, tail]) => head + tail),
);

/** Strings that stress quoting: reserved words, YAML syntax, padding, control and separator characters. */
const tricky = [
  "", " ", "\t", "true", "false", "yes", "No", "null", "ON", "#", "# comment", "a # b", "'", '"', "''",
  ":", "a: b", "key:", "[", "]", "[a, b]", "{", "}", "{a: 1}", ",", "---", "-", " lead", "trail ", "\\",
  "\\n", "\\u0041", "\n", "\r\n", "\u0000", "\u001f", "\u007f", "\u2028", "\u2029", "\uFEFF", "é", "日本語",
  "🎃", "a, b", "*.ts", "src/**/*.ts", "x\"y", "it's",
];
const pieceArb = fc.oneof(
  fc.constantFrom(...tricky),
  fc.string({ unit: "binary", maxLength: 8 }),
  fc.string({ unit: "grapheme-ascii", maxLength: 8 }),
);
const stringArb: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom(...tricky),
  fc.array(pieceArb, { maxLength: 4 }).map((parts) => parts.join("")),
  fc.string({ unit: "binary", maxLength: 20 }),
);

const valueArb: fc.Arbitrary<FrontMatterValue> = fc.oneof(
  stringArb,
  fc.boolean(),
  fc.array(stringArb, { maxLength: 5 }),
);

/** Valid FrontMatter records: unique keys, null prototype, insertion order preserved. */
const frontMatterArb: fc.Arbitrary<FrontMatter> = fc
  .uniqueArray(fc.tuple(keyArb, valueArb), { selector: ([key]) => key, maxLength: 8 })
  .map((entries) => {
    const fm = Object.create(null) as FrontMatter;
    for (const [key, value] of entries) fm[key] = value;
    return fm;
  });

/** Arbitrary bodies, including ones that begin with a BOM, `---`, or CRLF. */
const bodyArb: fc.Arbitrary<string> = fc.oneof(
  fc.string({ unit: "binary", maxLength: 40 }),
  fc
    .tuple(fc.constantFrom("", "\uFEFF", "---", "---\n", "\r\n", "\n", "# Title\n"), fc.string({ unit: "binary", maxLength: 30 }))
    .map(([prefix, rest]) => prefix + rest),
);

describe("printFrontMatter / parseFrontMatter (property)", () => {
  // Feature: core-parser-engine, Property 10: Front-matter round-trip
  // **Validates: Requirements 13.6**
  it("parsing the printed front matter plus a body reproduces the record and body", () => {
    fc.assert(
      fc.property(frontMatterArb, bodyArb, (fm, body) => {
        const result = parseFrontMatter(printFrontMatter(fm) + body);

        expect(result.issues).toEqual([]);
        expect(result.body).toBe(body);
        expect(Object.keys(result.frontMatter)).toEqual(Object.keys(fm));
        expect(result.frontMatter).toEqual(fm);
      }),
      { numRuns: 100 },
    );
  });
});
