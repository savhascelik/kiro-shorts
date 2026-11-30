import { describe, it, expect } from "vitest";
import { parseFrontMatter, printFrontMatter } from "../../src/kiro/front-matter";

// Unit tests for the front-matter YAML subset parser and printer.
// Validates: Requirements 13.1, 13.2, 13.3, 13.4, 13.5
const ISSUE = "invalid-front-matter";

/** Copy the null-prototype record into a plain object for comparison. */
const plain = (fm: object): Record<string, unknown> => ({ ...fm });

describe("parseFrontMatter", () => {
  describe("block detection (13.1)", () => {
    it("parses a block and returns the remaining text as the body", () => {
      const r = parseFrontMatter("---\ninclusion: always\n---\n# Title\n");
      expect(plain(r.frontMatter)).toEqual({ inclusion: "always" });
      expect(r.body).toBe("# Title\n");
      expect(r.issues).toEqual([]);
    });

    it("returns an empty body when the closing delimiter ends the text", () => {
      const r = parseFrontMatter("---\na: b\n---");
      expect(plain(r.frontMatter)).toEqual({ a: "b" });
      expect(r.body).toBe("");
      expect(r.issues).toEqual([]);
    });

    it("accepts an empty block", () => {
      const r = parseFrontMatter("---\n---\nbody");
      expect(plain(r.frontMatter)).toEqual({});
      expect(r.body).toBe("body");
      expect(r.issues).toEqual([]);
    });

    it("strips a leading BOM before detecting the block", () => {
      const r = parseFrontMatter("\uFEFF---\na: b\n---\nbody");
      expect(plain(r.frontMatter)).toEqual({ a: "b" });
      expect(r.body).toBe("body");
      expect(r.issues).toEqual([]);
    });

    it("tolerates CRLF and keeps the body verbatim", () => {
      const r = parseFrontMatter("---\r\na: b\r\nc: true\r\n---\r\nline1\r\nline2\r\n");
      expect(plain(r.frontMatter)).toEqual({ a: "b", c: true });
      expect(r.body).toBe("line1\r\nline2\r\n");
      expect(r.issues).toEqual([]);
    });

    it("returns a null-prototype record so __proto__ is an ordinary key", () => {
      const r = parseFrontMatter("---\n__proto__: x\nconstructor: y\n---\n");
      expect(Object.getPrototypeOf(r.frontMatter)).toBeNull();
      expect(Object.keys(r.frontMatter)).toEqual(["__proto__", "constructor"]);
      expect(r.frontMatter["__proto__"]).toBe("x");
      expect(r.issues).toEqual([]);
    });
  });

  describe("values and skipped lines (13.2)", () => {
    const parseOne = (line: string) => parseFrontMatter(`---\n${line}\n---\n`);

    it("reads booleans and keeps other words as strings", () => {
      const r = parseFrontMatter("---\nt: true\nf: false\ny: yes\nT: True\n---\n");
      expect(plain(r.frontMatter)).toEqual({ t: true, f: false, y: "yes", T: "True" });
    });

    it("reads `key:` alone as the empty string", () => {
      const r = parseOne("empty:");
      expect(plain(r.frontMatter)).toEqual({ empty: "" });
      expect(r.issues).toEqual([]);
    });

    it("trims spaces and tabs around values and accepts a tab after the colon", () => {
      const r = parseFrontMatter("---\na:   spaced out  \nb:\tvalue\t\n---\n");
      expect(plain(r.frontMatter)).toEqual({ a: "spaced out", b: "value" });
      expect(r.issues).toEqual([]);
    });

    it("keeps plain scalars verbatim with no inline comments", () => {
      const r = parseOne("pattern: src/**/*.ts # not a comment: really");
      expect(plain(r.frontMatter)).toEqual({ pattern: "src/**/*.ts # not a comment: really" });
      expect(r.issues).toEqual([]);
    });

    it("decodes double-quoted escapes", () => {
      const r = parseOne(String.raw`d: "a\\b\"c\nd\re\tf\u0041\u00e9"`);
      expect(r.frontMatter.d).toBe('a\\b"c\nd\re\tfA\u00e9');
      expect(r.issues).toEqual([]);
    });

    it("reads quoted true/false as strings", () => {
      const r = parseFrontMatter("---\na: \"true\"\nb: 'false'\n---\n");
      expect(plain(r.frontMatter)).toEqual({ a: "true", b: "false" });
    });

    it("decodes '' inside single-quoted strings and leaves backslashes alone", () => {
      const r = parseOne(String.raw`s: 'it''s a \n test'`);
      expect(r.frontMatter.s).toBe(String.raw`it's a \n test`);
      expect(r.issues).toEqual([]);
    });

    it("skips blank lines and # comment lines", () => {
      const r = parseFrontMatter("---\n# comment\n\n   \n\t# indented comment\na: b\n---\n");
      expect(plain(r.frontMatter)).toEqual({ a: "b" });
      expect(r.issues).toEqual([]);
    });

    it("accepts keys with digits, underscores, and hyphens", () => {
      const r = parseOne("_my-key_2: v");
      expect(plain(r.frontMatter)).toEqual({ "_my-key_2": "v" });
      expect(r.issues).toEqual([]);
    });

    describe("flow sequences", () => {
      it("reads plain and quoted items", () => {
        const r = parseOne(`tools: [a, "b, c", 'd''e',  f g ]`);
        expect(r.frontMatter.tools).toEqual(["a", "b, c", "d'e", "f g"]);
        expect(r.issues).toEqual([]);
      });

      it("reads [] and [ ] as empty lists", () => {
        const r = parseFrontMatter("---\na: []\nb: [ ]\n---\n");
        expect(plain(r.frontMatter)).toEqual({ a: [], b: [] });
        expect(r.issues).toEqual([]);
      });

      it("reads booleans inside a sequence as strings", () => {
        const r = parseOne("a: [true, false]");
        expect(r.frontMatter.a).toEqual(["true", "false"]);
      });

      it.each([
        ["trailing comma", "a: [x, y,]"],
        ["empty item", "a: [x, , y]"],
        ["missing close bracket", "a: [x, y"],
        ["nested sequence", "a: [x, [y]]"],
        ["text after a quoted item", `a: ["x" y]`],
      ])("flags a malformed sequence: %s", (_name, line) => {
        const r = parseOne(line);
        expect(plain(r.frontMatter)).toEqual({});
        expect(r.issues).toEqual([{ code: ISSUE, message: expect.any(String), line: 2 }]);
      });
    });
  });

  describe("no front matter (13.3)", () => {
    it("returns an empty record and the full text", () => {
      const text = "# Title\n\na: b\n---\n";
      const r = parseFrontMatter(text);
      expect(plain(r.frontMatter)).toEqual({});
      expect(r.body).toBe(text);
      expect(r.issues).toEqual([]);
    });

    it("does not treat an indented or longer delimiter as front matter", () => {
      for (const text of [" ---\na: b\n---\n", "----\na: b\n---\n", ""]) {
        const r = parseFrontMatter(text);
        expect(plain(r.frontMatter)).toEqual({});
        expect(r.body).toBe(text);
        expect(r.issues).toEqual([]);
      }
    });

    it("strips the BOM from the body", () => {
      const r = parseFrontMatter("\uFEFF# Title\n");
      expect(r.body).toBe("# Title\n");
      expect(r.issues).toEqual([]);
    });
  });

  describe("issues (13.4)", () => {
    it("reports a missing closing --- at line 1 with an empty record and the full body", () => {
      const r = parseFrontMatter("\uFEFF---\na: b\nc: d\n");
      expect(plain(r.frontMatter)).toEqual({});
      expect(r.body).toBe("---\na: b\nc: d\n");
      expect(r.issues).toEqual([{ code: ISSUE, message: expect.any(String), line: 1 }]);
    });

    it("reports a lone --- line as an unclosed block", () => {
      const r = parseFrontMatter("---");
      expect(plain(r.frontMatter)).toEqual({});
      expect(r.body).toBe("---");
      expect(r.issues).toEqual([{ code: ISSUE, message: expect.any(String), line: 1 }]);
    });

    it.each([
      ["no space after colon", "a:b"],
      ["no colon", "just text"],
      ["invalid key start", "1a: b"],
      ["indented key", " a: b"],
      ["space before colon", "a : b"],
      ["flow mapping", "a: {b: c}"],
      ["unterminated double quote", `a: "abc`],
      ["text after closing quote", `a: "abc" def`],
      ["unknown escape", String.raw`a: "\x41"`],
      ["short \\u escape", 'a: "\\u12"'],
      ["unterminated single quote", "a: 'abc"],
    ])("skips a malformed line with an issue at its line: %s", (_name, line) => {
      const r = parseFrontMatter(`---\nfirst: 1\n${line}\nlast: 2\n---\nbody`);
      expect(plain(r.frontMatter)).toEqual({ first: "1", last: "2" });
      expect(r.body).toBe("body");
      expect(r.issues).toEqual([{ code: ISSUE, message: expect.any(String), line: 3 }]);
    });

    it("keeps the first value of a duplicate key with an issue at the duplicate line", () => {
      const r = parseFrontMatter("---\na: first\n# note\nb: x\na: second\n---\nbody");
      expect(plain(r.frontMatter)).toEqual({ a: "first", b: "x" });
      expect(r.body).toBe("body");
      expect(r.issues).toEqual([{ code: ISSUE, message: expect.any(String), line: 5 }]);
    });

    it("counts lines after a BOM and with CRLF line endings", () => {
      const r = parseFrontMatter("\uFEFF---\r\na: b\r\nbad\r\na: c\r\n---\r\n");
      expect(plain(r.frontMatter)).toEqual({ a: "b" });
      expect(r.issues.map((i) => [i.code, i.line])).toEqual([
        [ISSUE, 3],
        [ISSUE, 4],
      ]);
    });

    it("does not treat a malformed line as claiming its key", () => {
      const r = parseFrontMatter("---\na: {x}\na: ok\n---\n");
      expect(plain(r.frontMatter)).toEqual({ a: "ok" });
      expect(r.issues).toEqual([{ code: ISSUE, message: expect.any(String), line: 2 }]);
    });
  });
});

describe("printFrontMatter (13.5)", () => {
  it("prints an empty record as two delimiter lines", () => {
    expect(printFrontMatter({})).toBe("---\n---\n");
  });

  it("prints one line per entry in insertion order", () => {
    expect(printFrontMatter({ zeta: "z", alpha: "a", mid: "m" })).toBe(
      "---\nzeta: z\nalpha: a\nmid: m\n---\n",
    );
  });

  it("prints booleans unquoted", () => {
    expect(printFrontMatter({ on: true, off: false })).toBe("---\non: true\noff: false\n---\n");
  });

  it("prints simple strings plain", () => {
    expect(printFrontMatter({ inclusion: "fileMatch", path: "src/a-b_c.ts", s: "two words" })).toBe(
      "---\ninclusion: fileMatch\npath: src/a-b_c.ts\ns: two words\n---\n",
    );
  });

  it("quotes reserved words, empty strings, and strings with special characters", () => {
    const out = printFrontMatter({
      a: "true",
      b: "No",
      c: "",
      d: "src/**/*.ts",
      e: 'say "hi"\n',
      f: " padded ",
      g: "#tag",
      h: "a:b",
    });
    expect(out).toBe(
      [
        "---",
        'a: "true"',
        'b: "No"',
        'c: ""',
        'd: "src/**/*.ts"',
        'e: "say \\"hi\\"\\n"',
        'f: " padded "',
        'g: "#tag"',
        'h: "a:b"',
        "---",
        "",
      ].join("\n"),
    );
  });

  it("escapes other control characters with \\u", () => {
    expect(printFrontMatter({ x: "a\u0001b\u2028" })).toBe('---\nx: "a\\u0001b\\u2028"\n---\n');
  });

  it("prints sequences with plain and quoted items", () => {
    expect(printFrontMatter({ tools: ["read", "write file", "a,b", "false"], none: [] })).toBe(
      '---\ntools: [read, write file, "a,b", "false"]\nnone: []\n---\n',
    );
  });

  it("omits entries with invalid keys or values", () => {
    const fm = { ok: "v", "bad key": "x", n: 1, list: ["a", 2] } as unknown as Record<string, string>;
    expect(printFrontMatter(fm)).toBe("---\nok: v\n---\n");
  });

  it("produces output that parses back to the same record", () => {
    const fm = { a: "plain", b: "true", c: "", d: 'q"\\\t', e: false, f: ["x", "y z", "[", "'"] };
    const r = parseFrontMatter(printFrontMatter(fm) + "body\n");
    expect(plain(r.frontMatter)).toEqual(fm);
    expect(r.body).toBe("body\n");
    expect(r.issues).toEqual([]);
  });
});
