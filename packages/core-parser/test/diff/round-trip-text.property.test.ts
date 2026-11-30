import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { parseUnifiedDiff, printUnifiedDiff } from "../../src/diff";

// Raw_Diff_Text is built here with git's own formatting rules, independent
// of `printUnifiedDiff`: paths with spaces stay unquoted (with git's trailing
// tab after `---`/`+++` names), paths with `"`, `\`, control characters, or
// non-ASCII are C-quoted with octal UTF-8 bytes, counts of 1 may be omitted,
// and line endings may be LF, CRLF, or mixed.

const join = (chars: readonly string[]): string => chars.join("");

// ---------- paths ----------

const pathChar = fc.oneof(
  {
    weight: 12,
    arbitrary: fc.constantFrom("a", "b", "c", "x", "y", "z", "0", "1", ".", "-", "_"),
  },
  { weight: 2, arbitrary: fc.constant(" ") },
  { weight: 2, arbitrary: fc.constantFrom("é", "日", "😀") },
  { weight: 1, arbitrary: fc.constantFrom('"', "\\", "\t", "\x01", "\x7f") },
);
const segment = fc.array(pathChar, { minLength: 1, maxLength: 6 }).map(join);
const pathArb = fc.array(segment, { minLength: 1, maxLength: 3 }).map((s) => s.join("/"));

const NAMED_ESCAPES: Readonly<Record<string, string>> = {
  '"': '\\"',
  "\\": "\\\\",
  "\t": "\\t",
  "\n": "\\n",
  "\x07": "\\a",
  "\b": "\\b",
  "\f": "\\f",
  "\r": "\\r",
  "\v": "\\v",
};
const encoder = new TextEncoder();
const octal = (byte: number): string => "\\" + byte.toString(8).padStart(3, "0");

/** Git quotes a name with `"`, `\`, control characters, or non-ASCII (core.quotePath). */
function gitNeedsQuote(name: string): boolean {
  return /["\\\x00-\x1f\x7f]|[^\x00-\x7f]/u.test(name);
}

/** C-style quote a name the way git does (spaces alone do not trigger quoting). */
function gitQuote(name: string): string {
  if (!gitNeedsQuote(name)) return name;
  let body = "";
  for (const ch of name) {
    const named = NAMED_ESCAPES[ch];
    const cp = ch.codePointAt(0) ?? 0;
    if (named !== undefined) body += named;
    else if (cp < 0x20 || cp === 0x7f) body += octal(cp);
    else if (cp < 0x80) body += ch;
    else for (const b of encoder.encode(ch)) body += octal(b);
  }
  return `"${body}"`;
}

/** `a/<path>` / `b/<path>` token, quoted as a whole when needed. */
const side = (prefix: string, path: string): string => gitQuote(prefix + path);

/** `--- a/<path>` style line; git appends a tab after unquoted names with spaces. */
function markerLine(marker: string, prefix: string, path: string): string {
  const token = side(prefix, path);
  const tab = !token.startsWith('"') && token.includes(" ") ? "\t" : "";
  return `${marker} ${token}${tab}`;
}

const gitLine = (oldPath: string, newPath: string): string =>
  `diff --git ${side("a/", oldPath)} ${side("b/", newPath)}`;

const hex = fc
  .array(fc.constantFrom(..."0123456789abcdef".split("")), { minLength: 7, maxLength: 7 })
  .map(join);
const indexLine = fc
  .tuple(hex, hex, fc.constantFrom("", " 100644", " 100755"))
  .map(([a, b, mode]) => `index ${a}..${b}${mode}`);

// ---------- hunks ----------

const lineTextChar = fc.oneof(
  {
    weight: 10,
    arbitrary: fc.constantFrom("a", "b", "x", " ", "{", "}", ";", "=", "(", ")"),
  },
  { weight: 2, arbitrary: fc.constantFrom("+", "-", "\\", "@", "\t", "é", "😀") },
  { weight: 1, arbitrary: fc.constant("\r") },
);
const genLine = fc.record({
  prefix: fc.constantFrom(" ", "+", "-"),
  text: fc.array(lineTextChar, { maxLength: 10 }).map(join),
  noNewline: fc.integer({ min: 0, max: 14 }).map((n) => n === 0),
});
const heading = fc.oneof(
  { weight: 3, arbitrary: fc.constant("") },
  {
    weight: 2,
    arbitrary: fc.constantFrom(" function foo() {", " class A", "  two spaces", "nospace", " "),
  },
);

const hunkArb = fc
  .record({
    oldStart: fc.nat({ max: 500 }),
    newStart: fc.nat({ max: 500 }),
    lines: fc.array(genLine, { maxLength: 8 }),
    heading,
    omitOne: fc.boolean(),
  })
  .map(({ oldStart, newStart, lines, heading, omitOne }) => {
    const oldCount = lines.filter((l) => l.prefix !== "+").length;
    const newCount = lines.filter((l) => l.prefix !== "-").length;
    const range = (start: number, count: number): string =>
      count === 1 && omitOne ? `${start}` : `${start},${count}`;
    const out = [`@@ -${range(oldStart, oldCount)} +${range(newStart, newCount)} @@${heading}`];
    for (const line of lines) {
      out.push(line.prefix + line.text);
      if (line.noNewline) out.push("\\ No newline at end of file");
    }
    return out;
  });
const hunks = fc.array(hunkArb, { minLength: 1, maxLength: 3 }).map((h) => h.flat());
const optionalHunks = fc.oneof(fc.constant<string[]>([]), hunks);

// ---------- sections ----------

const modified = fc
  .record({ path: pathArb, index: indexLine, body: hunks })
  .map(({ path, index, body }) => [
    gitLine(path, path),
    index,
    markerLine("---", "a/", path),
    markerLine("+++", "b/", path),
    ...body,
  ]);

const added = fc
  .record({ path: pathArb, index: indexLine, body: optionalHunks })
  .map(({ path, index, body }) => [
    gitLine(path, path),
    "new file mode 100644",
    index,
    ...(body.length > 0 ? ["--- /dev/null", markerLine("+++", "b/", path), ...body] : []),
  ]);

const deleted = fc
  .record({ path: pathArb, index: indexLine, body: optionalHunks })
  .map(({ path, index, body }) => [
    gitLine(path, path),
    "deleted file mode 100644",
    index,
    ...(body.length > 0 ? [markerLine("---", "a/", path), "+++ /dev/null", ...body] : []),
  ]);

const renamedOrCopied = fc
  .record({
    from: pathArb,
    to: pathArb,
    kind: fc.constantFrom("rename", "copy"),
    similarity: fc.integer({ min: 50, max: 100 }),
    index: indexLine,
    body: optionalHunks,
  })
  .map(({ from, to, kind, similarity, index, body }) => [
    gitLine(from, to),
    `similarity index ${similarity}%`,
    `${kind} from ${gitQuote(from)}`,
    `${kind} to ${gitQuote(to)}`,
    ...(body.length > 0
      ? [index, markerLine("---", "a/", from), markerLine("+++", "b/", to), ...body]
      : []),
  ]);

const modeChange = fc
  .record({ path: pathArb, index: indexLine, body: optionalHunks })
  .map(({ path, index, body }) => [
    gitLine(path, path),
    "old mode 100644",
    "new mode 100755",
    ...(body.length > 0
      ? [index, markerLine("---", "a/", path), markerLine("+++", "b/", path), ...body]
      : []),
  ]);

const binary = fc
  .record({
    path: pathArb,
    index: indexLine,
    change: fc.constantFrom("modified", "added", "deleted"),
    patch: fc.boolean(),
  })
  .map(({ path, index, change, patch }) => {
    const out = [gitLine(path, path)];
    if (change === "added") out.push("new file mode 100644");
    if (change === "deleted") out.push("deleted file mode 100644");
    out.push(index);
    if (patch) {
      out.push("GIT binary patch", "literal 12", "TcmZ?wbaR%r-|_Mh3j=@m", "", "literal 0", "HcmV?d00001", "");
    } else {
      const a = change === "added" ? "/dev/null" : side("a/", path);
      const b = change === "deleted" ? "/dev/null" : side("b/", path);
      out.push(`Binary files ${a} and ${b} differ`);
    }
    return out;
  });

const sectionArb = fc.oneof(
  { weight: 4, arbitrary: modified },
  { weight: 2, arbitrary: added },
  { weight: 2, arbitrary: deleted },
  { weight: 2, arbitrary: renamedOrCopied },
  { weight: 1, arbitrary: modeChange },
  { weight: 2, arbitrary: binary },
);

// Junk before the first section (format-patch preamble) and between sections.
// Lines between sections must not look like hunk body lines.
const combinedDiff = [
  "diff --cc merged.txt",
  "index 1111111,2222222..3333333",
  "@@@ -1,1 -1,1 +1,1 @@@",
  "- a",
  " +b",
];
const preambleLine = fc.constantFrom(
  "From 0123456789abcdef0123456789abcdef01234567 Mon Sep 17 00:00:00 2001",
  "Subject: [PATCH] fix things",
  "",
  "---",
  " src/x.ts | 2 +-",
  " 1 file changed, 1 insertion(+), 1 deletion(-)",
);
const preamble = fc.oneof(
  fc.array(preambleLine, { maxLength: 4 }),
  fc.constant(combinedDiff),
);
const between = fc.oneof(
  { weight: 4, arbitrary: fc.constant<string[]>([]) },
  { weight: 1, arbitrary: fc.constantFrom([""], ["note: stray line"], combinedDiff) },
);

interface DiffLines {
  lines: string[];
  eol: "lf" | "crlf" | "mixed";
  mixedBits: boolean[];
  finalNewline: boolean;
}

const diffLinesArb: fc.Arbitrary<DiffLines> = fc
  .record({
    preamble,
    sections: fc.array(fc.tuple(sectionArb, between), { minLength: 1, maxLength: 4 }),
    eol: fc.constantFrom<DiffLines["eol"]>("lf", "crlf", "mixed"),
    mixedBits: fc.array(fc.boolean(), { minLength: 16, maxLength: 16 }),
    finalNewline: fc.boolean(),
  })
  .map(({ preamble, sections, eol, mixedBits, finalNewline }) => ({
    lines: [...preamble, ...sections.flatMap(([s, junk]) => [...s, ...junk])],
    eol,
    mixedBits,
    finalNewline,
  }));

function render({ lines, eol, mixedBits, finalNewline }: DiffLines): string {
  const ending = (i: number): string => {
    if (eol === "lf") return "\n";
    if (eol === "crlf") return "\r\n";
    return mixedBits[i % mixedBits.length] === true ? "\r\n" : "\n";
  };
  let text = "";
  lines.forEach((line, i) => {
    text += line;
    if (i < lines.length - 1 || finalNewline) text += ending(i);
  });
  return text;
}

const structuredText = diffLinesArb.map(render);

// One random line-level mutation of a structured diff (often still valid).
const mutatedText = fc
  .record({
    diff: diffLinesArb,
    at: fc.nat(),
    op: fc.constantFrom("delete", "duplicate", "insert", "truncate"),
    insert: fc.string({ maxLength: 10 }),
  })
  .map(({ diff, at, op, insert }) => {
    const lines = [...diff.lines];
    const i = at % lines.length;
    const line = lines[i] ?? "";
    if (op === "delete") lines.splice(i, 1);
    else if (op === "duplicate") lines.splice(i, 0, line);
    else if (op === "insert") lines.splice(i, 0, insert);
    else lines[i] = line.slice(0, Math.floor(line.length / 2));
    return render({ ...diff, lines });
  });

// Arbitrary text assembled from diff-like fragments and random strings.
const fragment = fc.oneof(
  fc.constantFrom(
    "diff --git a/x b/x",
    'diff --git "a/\\303\\251" "b/\\303\\251"',
    "--- a/x",
    "+++ b/y",
    "--- /dev/null",
    "+++ /dev/null",
    "@@ -1 +1 @@",
    "@@ -0,0 +1,2 @@ h",
    "+a",
    "-b",
    " c",
    "\\ No newline at end of file",
    "rename from q",
    "rename to r",
    "new file mode 100644",
    "Binary files a/x and b/x differ",
    "",
  ),
  fc.string({ maxLength: 8 }),
);
const arbitraryText = fc
  .tuple(fc.array(fragment, { maxLength: 12 }), fc.constantFrom("\n", "\r\n", "\r"))
  .map(([parts, eol]) => parts.join(eol));

const rawDiffText = fc.oneof(
  { weight: 8, arbitrary: structuredText },
  { weight: 1, arbitrary: mutatedText },
  { weight: 1, arbitrary: arbitraryText },
  { weight: 1, arbitrary: fc.string() },
);

describe("parseUnifiedDiff / printUnifiedDiff (property)", () => {
  it("structured generator produces issue-free diffs with files (non-vacuity check)", () => {
    const samples = fc.sample(structuredText, 100);
    const accepted = samples.filter((text) => {
      const parsed = parseUnifiedDiff(text);
      return parsed.issues.length === 0 && parsed.files.length > 0;
    });
    expect(accepted.length).toBeGreaterThanOrEqual(90);
  });

  // Feature: core-parser-engine, Property 9: Diff parse/print/parse round-trip from text
  // **Validates: Requirements 9.3**
  it("parse → print → parse reproduces the first parse for issue-free text", () => {
    fc.assert(
      fc.property(rawDiffText, (text) => {
        const first = parseUnifiedDiff(text);
        fc.pre(first.issues.length === 0);

        const second = parseUnifiedDiff(printUnifiedDiff(first.files));

        expect(second.issues).toStrictEqual([]);
        expect(second.files).toStrictEqual(first.files);
      }),
      { numRuns: 100 },
    );
  });
});
