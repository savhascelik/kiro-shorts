/**
 * Unit tests for `parseUnifiedDiff` edge cases (Requirements 7.1–7.11).
 */

import { describe, expect, it } from "vitest";
import { parseUnifiedDiff } from "../../src/diff";
import type { FileDiff } from "../../src/diff";

/** Join lines with LF; a trailing newline mirrors real `git diff` output. */
function diff(...lines: string[]): string {
  return lines.join("\n") + "\n";
}

const MODIFIED = diff(
  "diff --git a/src/app.ts b/src/app.ts",
  "index 1111111..2222222 100644",
  "--- a/src/app.ts",
  "+++ b/src/app.ts",
  "@@ -1,3 +1,3 @@ export function main() {",
  " const a = 1;",
  "-const b = 2;",
  "+const b = 3;",
  " const c = 4;",
);

describe("parseUnifiedDiff: empty and non-git input (7.11)", () => {
  it("returns nothing for empty input", () => {
    expect(parseUnifiedDiff("")).toEqual({ files: [], issues: [] });
  });

  it("returns nothing for text with no diff --git section", () => {
    const plain = diff("just some text", "--- a/x", "+++ b/x", "@@ -1 +1 @@", "-a", "+b");
    expect(parseUnifiedDiff(plain)).toEqual({ files: [], issues: [] });
  });
});

describe("parseUnifiedDiff: statuses and paths (7.2–7.5)", () => {
  it("parses a modified file into a full model", () => {
    const expected: FileDiff = {
      oldPath: "src/app.ts",
      newPath: "src/app.ts",
      status: "modified",
      isBinary: false,
      patchUnavailable: false,
      hunks: [
        {
          oldStart: 1,
          oldCount: 3,
          newStart: 1,
          newCount: 3,
          heading: "export function main() {",
          lines: [
            { kind: "context", text: "const a = 1;" },
            { kind: "delete", text: "const b = 2;" },
            { kind: "add", text: "const b = 3;" },
            { kind: "context", text: "const c = 4;" },
          ],
        },
      ],
    };
    expect(parseUnifiedDiff(MODIFIED)).toEqual({ files: [expected], issues: [] });
  });

  it("uses an empty heading when nothing follows the second @@", () => {
    const text = diff("diff --git a/x b/x", "--- a/x", "+++ b/x", "@@ -1 +1 @@", "-a", "+b");
    expect(parseUnifiedDiff(text).files[0]?.hunks[0]?.heading).toBe("");
  });

  it("marks --- /dev/null as added and stores the real path on both sides", () => {
    const text = diff(
      "diff --git a/docs/new.md b/docs/new.md",
      "new file mode 100644",
      "index 0000000..3333333",
      "--- /dev/null",
      "+++ b/docs/new.md",
      "@@ -0,0 +1,2 @@",
      "+# Title",
      "+body",
    );
    const { files, issues } = parseUnifiedDiff(text);
    expect(issues).toEqual([]);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatchObject({
      oldPath: "docs/new.md",
      newPath: "docs/new.md",
      status: "added",
      isBinary: false,
    });
    expect(files[0]?.hunks[0]).toMatchObject({ oldStart: 0, oldCount: 0, newStart: 1, newCount: 2 });
  });

  it("marks +++ /dev/null as deleted and stores the real path on both sides", () => {
    const text = diff(
      "diff --git a/old.txt b/old.txt",
      "deleted file mode 100644",
      "index 4444444..0000000",
      "--- a/old.txt",
      "+++ /dev/null",
      "@@ -1 +0,0 @@",
      "-gone",
    );
    const { files, issues } = parseUnifiedDiff(text);
    expect(issues).toEqual([]);
    expect(files[0]).toMatchObject({ oldPath: "old.txt", newPath: "old.txt", status: "deleted" });
    expect(files[0]?.hunks[0]).toMatchObject({ oldStart: 1, oldCount: 1, newStart: 0, newCount: 0 });
    expect(files[0]?.hunks[0]?.lines).toEqual([{ kind: "delete", text: "gone" }]);
  });

  it("takes rename paths from rename from / rename to", () => {
    const text = diff(
      "diff --git a/lib/old-name.ts b/lib/new-name.ts",
      "similarity index 100%",
      "rename from lib/old-name.ts",
      "rename to lib/new-name.ts",
    );
    const { files, issues } = parseUnifiedDiff(text);
    expect(issues).toEqual([]);
    expect(files).toEqual([
      {
        oldPath: "lib/old-name.ts",
        newPath: "lib/new-name.ts",
        status: "renamed",
        isBinary: false,
        patchUnavailable: false,
        hunks: [],
      },
    ]);
  });

  it("keeps hunks of a rename with edits", () => {
    const text = diff(
      "diff --git a/a.txt b/b.txt",
      "similarity index 80%",
      "rename from a.txt",
      "rename to b.txt",
      "index 5555555..6666666 100644",
      "--- a/a.txt",
      "+++ b/b.txt",
      "@@ -1,2 +1,2 @@",
      " keep",
      "-old",
      "+new",
    );
    const { files } = parseUnifiedDiff(text);
    expect(files[0]).toMatchObject({ oldPath: "a.txt", newPath: "b.txt", status: "renamed" });
    expect(files[0]?.hunks).toHaveLength(1);
  });

  it("returns files in input order", () => {
    const text =
      MODIFIED +
      diff("diff --git a/z.txt b/z.txt", "--- a/z.txt", "+++ b/z.txt", "@@ -1 +1 @@", "-1", "+2") +
      diff("diff --git a/m.txt b/m.txt", "--- a/m.txt", "+++ b/m.txt", "@@ -1 +1 @@", "-1", "+2");
    const paths = parseUnifiedDiff(text).files.map((f) => f.newPath);
    expect(paths).toEqual(["src/app.ts", "z.txt", "m.txt"]);
  });
});

describe("parseUnifiedDiff: binary sections (7.6)", () => {
  it("flags Binary files ... differ with zero hunks", () => {
    const text = diff(
      "diff --git a/img/logo.png b/img/logo.png",
      "index 7777777..8888888 100644",
      "Binary files a/img/logo.png and b/img/logo.png differ",
    );
    const { files, issues } = parseUnifiedDiff(text);
    expect(issues).toEqual([]);
    expect(files).toEqual([
      {
        oldPath: "img/logo.png",
        newPath: "img/logo.png",
        status: "modified",
        isBinary: true,
        patchUnavailable: false,
        hunks: [],
      },
    ]);
  });

  it("treats a binary add from /dev/null as added", () => {
    const text = diff(
      "diff --git a/icon.png b/icon.png",
      "new file mode 100644",
      "index 0000000..9999999",
      "Binary files /dev/null and b/icon.png differ",
    );
    expect(parseUnifiedDiff(text).files[0]).toMatchObject({
      oldPath: "icon.png",
      newPath: "icon.png",
      status: "added",
      isBinary: true,
      hunks: [],
    });
  });

  it("flags GIT binary patch and skips its payload", () => {
    const text =
      diff(
        "diff --git a/data.bin b/data.bin",
        "index aaaaaaa..bbbbbbb 100644",
        "GIT binary patch",
        "literal 12",
        "zcmZ?wbhEHbRA2xC0$c$K",
        "",
        "literal 8",
        "PcmZ?wbhEHbRA2xC0$c$K",
        "",
      ) + MODIFIED;
    const { files, issues } = parseUnifiedDiff(text);
    expect(issues).toEqual([]);
    expect(files).toHaveLength(2);
    expect(files[0]).toMatchObject({ newPath: "data.bin", isBinary: true, hunks: [] });
    expect(files[1]?.newPath).toBe("src/app.ts");
  });
});

describe("parseUnifiedDiff: quoted paths (7.7)", () => {
  it("decodes octal UTF-8 bytes and spaces in quoted paths", () => {
    const text = diff(
      'diff --git "a/docs/caf\\303\\251 menu.md" "b/docs/caf\\303\\251 menu.md"',
      'index 1234567..89abcde 100644',
      '--- "a/docs/caf\\303\\251 menu.md"',
      '+++ "b/docs/caf\\303\\251 menu.md"',
      "@@ -1 +1 @@",
      "-a",
      "+b",
    );
    const { files, issues } = parseUnifiedDiff(text);
    expect(issues).toEqual([]);
    expect(files[0]).toMatchObject({
      oldPath: "docs/café menu.md",
      newPath: "docs/café menu.md",
      status: "modified",
    });
  });

  it("decodes tab, newline, and quote escapes", () => {
    const text = diff(
      'diff --git "a/x\\ty\\n\\"z\\"" "b/x\\ty\\n\\"z\\""',
      '--- "a/x\\ty\\n\\"z\\""',
      '+++ "b/x\\ty\\n\\"z\\""',
      "@@ -1 +1 @@",
      "-a",
      "+b",
    );
    expect(parseUnifiedDiff(text).files[0]?.newPath).toBe('x\ty\n"z"');
  });

  it("decodes quoted rename paths", () => {
    const text = diff(
      'diff --git "a/\\346\\227\\247.txt" "b/\\346\\226\\260.txt"',
      "similarity index 100%",
      'rename from "\\346\\227\\247.txt"',
      'rename to "\\346\\226\\260.txt"',
    );
    expect(parseUnifiedDiff(text).files[0]).toMatchObject({
      oldPath: "旧.txt",
      newPath: "新.txt",
      status: "renamed",
    });
  });
});

describe("parseUnifiedDiff: hunk headers and markers (7.8, 7.9)", () => {
  it("defaults omitted counts to 1", () => {
    const text = diff(
      "diff --git a/x b/x",
      "--- a/x",
      "+++ b/x",
      "@@ -7 +7 @@ heading",
      "-old",
      "+new",
      "@@ -20,2 +20 @@",
      " keep",
      "-drop",
    );
    const { files, issues } = parseUnifiedDiff(text);
    expect(issues).toEqual([]);
    const [first, second] = files[0]?.hunks ?? [];
    expect(first).toMatchObject({ oldStart: 7, oldCount: 1, newStart: 7, newCount: 1, heading: "heading" });
    expect(second).toMatchObject({ oldStart: 20, oldCount: 2, newStart: 20, newCount: 1 });
  });

  it("records no-newline markers on the preceding line and drops them", () => {
    const text = diff(
      "diff --git a/x b/x",
      "--- a/x",
      "+++ b/x",
      "@@ -1,2 +1,2 @@",
      " first",
      "-old",
      "\\ No newline at end of file",
      "+new",
      "\\ No newline at end of file",
    );
    const { files, issues } = parseUnifiedDiff(text);
    expect(issues).toEqual([]);
    const lines = files[0]?.hunks[0]?.lines ?? [];
    expect(lines).toEqual([
      { kind: "context", text: "first" },
      { kind: "delete", text: "old", noNewlineAtEof: true },
      { kind: "add", text: "new", noNewlineAtEof: true },
    ]);
    expect(lines[0]).not.toHaveProperty("noNewlineAtEof");
  });

  it("accepts a marker on the final line of the new side only", () => {
    const text = diff(
      "diff --git a/x b/x",
      "--- a/x",
      "+++ b/x",
      "@@ -1 +1,2 @@",
      " same",
      "+tail",
      "\\ No newline at end of file",
    );
    const lines = parseUnifiedDiff(text).files[0]?.hunks[0]?.lines ?? [];
    expect(lines).toEqual([
      { kind: "context", text: "same" },
      { kind: "add", text: "tail", noNewlineAtEof: true },
    ]);
  });
});

describe("parseUnifiedDiff: malformed hunks (7.10)", () => {
  it("drops a file with a malformed header and reports its header line", () => {
    const text =
      MODIFIED +
      diff("diff --git a/bad.ts b/bad.ts", "--- a/bad.ts", "+++ b/bad.ts", "@@ -x,1 +1 @@", "-a", "+b");
    const { files, issues } = parseUnifiedDiff(text);
    expect(files.map((f) => f.newPath)).toEqual(["src/app.ts"]);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ code: "malformed-hunk", path: "bad.ts", line: 13 });
  });

  it("drops a file whose body is shorter than its header counts", () => {
    const text =
      diff("diff --git a/short.ts b/short.ts", "--- a/short.ts", "+++ b/short.ts", "@@ -1,3 +1,3 @@", " a", "-b", "+c") +
      MODIFIED;
    const { files, issues } = parseUnifiedDiff(text);
    expect(files.map((f) => f.newPath)).toEqual(["src/app.ts"]);
    expect(issues).toEqual([expect.objectContaining({ code: "malformed-hunk", path: "short.ts", line: 4 })]);
  });

  it("drops a file whose body has more lines than its header counts", () => {
    const text = diff(
      "diff --git a/long.ts b/long.ts",
      "--- a/long.ts",
      "+++ b/long.ts",
      "@@ -1 +1 @@",
      "-a",
      "+b",
      "+extra",
    );
    const { files, issues } = parseUnifiedDiff(text);
    expect(files).toEqual([]);
    expect(issues).toEqual([expect.objectContaining({ code: "malformed-hunk", path: "long.ts", line: 4 })]);
  });

  it("reports the line of the failing hunk, not the first hunk", () => {
    const text = diff(
      "diff --git a/two.ts b/two.ts",
      "--- a/two.ts",
      "+++ b/two.ts",
      "@@ -1 +1 @@",
      "-a",
      "+b",
      "@@ -10,2 +10,2 @@",
      " only one line",
    );
    const { files, issues } = parseUnifiedDiff(text);
    expect(files).toEqual([]);
    expect(issues).toEqual([expect.objectContaining({ code: "malformed-hunk", path: "two.ts", line: 7 })]);
  });

  it("uses the new path of a renamed file in the issue", () => {
    const text = diff(
      "diff --git a/from.ts b/to.ts",
      "rename from from.ts",
      "rename to to.ts",
      "--- a/from.ts",
      "+++ b/to.ts",
      "@@ -1,2 +1,2 @@",
      "-a",
    );
    expect(parseUnifiedDiff(text).issues).toEqual([
      expect.objectContaining({ code: "malformed-hunk", path: "to.ts", line: 6 }),
    ]);
  });
});

describe("parseUnifiedDiff: CRLF input (7.1)", () => {
  it("parses CRLF input the same as LF input", () => {
    const lf =
      MODIFIED +
      diff("diff --git a/x b/x", "--- a/x", "+++ b/x", "@@ -1 +1 @@", "-a", "\\ No newline at end of file", "+b");
    const crlf = lf.replace(/\n/g, "\r\n");
    const result = parseUnifiedDiff(crlf);
    expect(result).toEqual(parseUnifiedDiff(lf));
    expect(result.files).toHaveLength(2);
    expect(JSON.stringify(result)).not.toContain("\\r");
  });

  it("reports LF-based line numbers for CRLF malformed hunks", () => {
    const crlf = diff("diff --git a/x b/x", "--- a/x", "+++ b/x", "@@ -1,2 +1 @@", "-a").replace(/\n/g, "\r\n");
    expect(parseUnifiedDiff(crlf).issues).toEqual([
      expect.objectContaining({ code: "malformed-hunk", path: "x", line: 4 }),
    ]);
  });
});
