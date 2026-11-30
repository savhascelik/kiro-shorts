/**
 * Unit tests for `parseGitLog` (Requirements 8.1–8.6).
 */

import { describe, expect, it } from "vitest";
import { parseGitLog } from "../../src/diff";

const SHA_A = "a".repeat(40);
const SHA_B = "0123456789abcdef0123456789abcdef01234567";
const SHA_C = "FEDCBA9876543210FEDCBA9876543210FEDCBA98";

/** Join lines with LF and a trailing newline, like real `git log -p` output. */
function log(...lines: string[]): string {
  return lines.join("\n") + "\n";
}

describe("parseGitLog: commit splitting (8.1)", () => {
  it("returns nothing for empty input", () => {
    expect(parseGitLog("")).toEqual({ commits: [], issues: [] });
  });

  it("returns one commit per header in input order, ignoring leading text", () => {
    const text = log(
      "warning: some preamble",
      "commit abc123",
      `commit ${SHA_A} (HEAD -> main, origin/main)`,
      "Author: Ada Lovelace <ada@example.com>",
      "Date:   Mon Oct 6 12:00:00 2025 +0200",
      "",
      "    First",
      "",
      `commit ${SHA_C}`,
      "Author: Alan Turing <alan@example.com>",
      "Date:   Tue Oct 7 08:30:00 2025 +0000",
      "",
      "    Second",
    );
    const { commits, issues } = parseGitLog(text);
    expect(issues).toEqual([]);
    expect(commits.map((c) => c.sha)).toEqual([SHA_A, SHA_C]);
    expect(commits.map((c) => c.message)).toEqual(["First", "Second"]);
  });
});

describe("parseGitLog: header fields and message (8.2, 8.3, 8.6)", () => {
  it("parses author, raw date, message, and diff of a commit", () => {
    const text = log(
      `commit ${SHA_B}`,
      "Author: Grace Hopper <grace@example.com>",
      "Date:   Wed Oct 8 09:15:42 2025 -0500",
      "",
      "    Fix the compiler",
      "",
      "    Longer body line one.",
      "      indented code sample",
      "",
      "diff --git a/src/cc.ts b/src/cc.ts",
      "index 1111111..2222222 100644",
      "--- a/src/cc.ts",
      "+++ b/src/cc.ts",
      "@@ -1 +1 @@",
      "-bug",
      "+fix",
    );
    const { commits, issues } = parseGitLog(text);
    expect(issues).toEqual([]);
    expect(commits).toEqual([
      {
        sha: SHA_B,
        parentShas: [],
        authorName: "Grace Hopper",
        authorEmail: "grace@example.com",
        authorDate: "Wed Oct 8 09:15:42 2025 -0500",
        message: "Fix the compiler\n\nLonger body line one.\n  indented code sample",
        files: [
          {
            oldPath: "src/cc.ts",
            newPath: "src/cc.ts",
            status: "modified",
            isBinary: false,
            patchUnavailable: false,
            hunks: [
              {
                oldStart: 1,
                oldCount: 1,
                newStart: 1,
                newCount: 1,
                heading: "",
                lines: [
                  { kind: "delete", text: "bug" },
                  { kind: "add", text: "fix" },
                ],
              },
            ],
          },
        ],
      },
    ]);
  });

  it("stores the date string unparsed", () => {
    const text = log(
      `commit ${SHA_A}`,
      "Author: A <a@example.com>",
      "Date:     2025-10-06T12:00:00+02:00   ",
      "",
      "    msg",
    );
    expect(parseGitLog(text).commits[0]?.authorDate).toBe("2025-10-06T12:00:00+02:00");
  });

  it("stores Merge: parent SHA prefixes", () => {
    const text = log(
      `commit ${SHA_A}`,
      "Merge: 1a2b3c4 5d6e7f8",
      "Author: Merger <merge@example.com>",
      "Date:   Thu Oct 9 10:00:00 2025 +0000",
      "",
      "    Merge branch 'feature'",
    );
    const [commit] = parseGitLog(text).commits;
    expect(commit?.parentShas).toEqual(["1a2b3c4", "5d6e7f8"]);
    expect(commit?.authorName).toBe("Merger");
    expect(commit?.message).toBe("Merge branch 'feature'");
    expect(commit?.files).toEqual([]);
  });

  it("trims leading and trailing blank message lines but keeps inner blanks", () => {
    const text = log(
      `commit ${SHA_A}`,
      "Author: A <a@example.com>",
      "Date:   d",
      "",
      "    ",
      "    Subject",
      "    ",
      "    Body",
      "    ",
      "",
    );
    expect(parseGitLog(text).commits[0]?.message).toBe("Subject\n\nBody");
  });

  it("returns an empty message when the commit has none", () => {
    const text = log(`commit ${SHA_A}`, "Author: A <a@example.com>", "Date:   d", "");
    expect(parseGitLog(text).commits[0]?.message).toBe("");
  });
});

describe("parseGitLog: diffs (8.4)", () => {
  it("attaches each commit's files to that commit", () => {
    const text = log(
      `commit ${SHA_A}`,
      "Author: A <a@example.com>",
      "Date:   d1",
      "",
      "    Add file",
      "",
      "diff --git a/new.txt b/new.txt",
      "new file mode 100644",
      "--- /dev/null",
      "+++ b/new.txt",
      "@@ -0,0 +1 @@",
      "+hello",
      "",
      `commit ${SHA_B}`,
      "Author: B <b@example.com>",
      "Date:   d2",
      "",
      "    Remove file",
      "",
      "diff --git a/gone.txt b/gone.txt",
      "deleted file mode 100644",
      "--- a/gone.txt",
      "+++ /dev/null",
      "@@ -1 +0,0 @@",
      "-bye",
    );
    const { commits, issues } = parseGitLog(text);
    expect(issues).toEqual([]);
    expect(commits[0]?.files.map((f) => [f.newPath, f.status])).toEqual([["new.txt", "added"]]);
    expect(commits[1]?.files.map((f) => [f.newPath, f.status])).toEqual([["gone.txt", "deleted"]]);
  });

  it("reports malformed hunks with line numbers in the full input", () => {
    const text = log(
      `commit ${SHA_A}`,
      "Author: A <a@example.com>",
      "Date:   d1",
      "",
      "    ok",
      "",
      `commit ${SHA_B}`,
      "Author: B <b@example.com>",
      "Date:   d2",
      "",
      "    broken",
      "",
      "diff --git a/bad.ts b/bad.ts",
      "--- a/bad.ts",
      "+++ b/bad.ts",
      "@@ -1,2 +1,2 @@",
      "-only one",
      "",
      `commit ${SHA_C}`,
      "Author: C <c@example.com>",
      "Date:   d3",
      "",
      "    after",
    );
    const { commits, issues } = parseGitLog(text);
    expect(commits).toHaveLength(3);
    expect(commits[1]?.files).toEqual([]);
    expect(issues).toEqual([expect.objectContaining({ code: "malformed-hunk", path: "bad.ts", line: 16 })]);
  });
});

describe("parseGitLog: missing author (8.5)", () => {
  it("keeps the commit with empty author fields and reports its header line", () => {
    const text = log(
      `commit ${SHA_A}`,
      "Author: A <a@example.com>",
      "Date:   d1",
      "",
      "    first",
      "",
      `commit ${SHA_B}`,
      "Date:   d2",
      "",
      "    no author here",
    );
    const { commits, issues } = parseGitLog(text);
    expect(commits).toHaveLength(2);
    expect(commits[1]).toMatchObject({
      sha: SHA_B,
      authorName: "",
      authorEmail: "",
      authorDate: "d2",
      message: "no author here",
    });
    expect(issues).toEqual([expect.objectContaining({ code: "missing-author", line: 7 })]);
  });

  it("reports a bare commit header followed directly by another", () => {
    const text = log(`commit ${SHA_A}`, `commit ${SHA_B}`, "Author: B <b@example.com>", "Date:   d");
    const { commits, issues } = parseGitLog(text);
    expect(commits.map((c) => c.sha)).toEqual([SHA_A, SHA_B]);
    expect(commits[0]).toMatchObject({ authorName: "", authorEmail: "", message: "", files: [] });
    expect(issues).toEqual([expect.objectContaining({ code: "missing-author", line: 1 })]);
  });
});

describe("parseGitLog: CRLF input (7.1)", () => {
  it("parses CRLF input the same as LF input", () => {
    const lf = log(
      `commit ${SHA_A}`,
      "Merge: 1111111 2222222",
      "Author: A <a@example.com>",
      "Date:   d",
      "",
      "    Subject",
      "",
      "    Body",
      "",
      "diff --git a/x b/x",
      "--- a/x",
      "+++ b/x",
      "@@ -1 +1 @@",
      "-a",
      "+b",
      "",
      `commit ${SHA_B}`,
      "Date:   d",
    );
    const crlf = lf.replace(/\n/g, "\r\n");
    const result = parseGitLog(crlf);
    expect(result).toEqual(parseGitLog(lf));
    expect(result.commits[0]?.message).toBe("Subject\n\nBody");
    expect(result.commits[0]?.files).toHaveLength(1);
    expect(result.issues).toEqual([expect.objectContaining({ code: "missing-author", line: 17 })]);
    expect(JSON.stringify(result)).not.toContain("\\r");
  });

  it("strips CR runs before line breaks exactly like parseUnifiedDiff", () => {
    const lf = log(
      `commit ${SHA_A}`,
      "Author: A <a@example.com>",
      "Date:   d",
      "",
      "    Subject",
      "",
      "diff --git a/x b/x",
      "--- a/x",
      "+++ b/x",
      "@@ -1 +1 @@",
      "-a",
      "+b",
    );
    const result = parseGitLog(lf.replace(/\n/g, "\r\r\n"));
    expect(result).toEqual(parseGitLog(lf));
    expect(result.commits[0]?.files[0]?.hunks[0]?.lines.map((l) => l.text)).toEqual(["a", "b"]);
    expect(JSON.stringify(result)).not.toContain("\\r");
  });
});
