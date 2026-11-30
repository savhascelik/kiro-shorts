// apps/web-studio/src/feed/load-git-log.test.ts
// Local `git log -p` loading (Requirements 10.7, 10.8, 10.9, 13.2).
import { describe, expect, it } from "vitest";
import { validateReelFeed } from "@kiro-shorts/core-parser";
import { loadGitLogText } from "./load-git-log";
import { formatLoadError, NO_COMMITS_MESSAGE } from "./messages";

const SHA_A = "a".repeat(40);
const SHA_B = "b".repeat(40);

/** One commit that adds a small file, in `git log -p` format. */
const SMALL_GIT_LOG = [
  `commit ${SHA_A}`,
  "Author: Dev Example <dev@example.com>",
  "Date:   Mon Jan 5 10:00:00 2026 +0000",
  "",
  "    Add greeting helper",
  "",
  "diff --git a/src/greet.ts b/src/greet.ts",
  "new file mode 100644",
  "index 0000000..1111111",
  "--- /dev/null",
  "+++ b/src/greet.ts",
  "@@ -0,0 +1,3 @@",
  "+export function greet(name: string): string {",
  "+  return `Hello, ${name}`;",
  "+}",
  "",
].join("\n");

/** A second commit whose hunk header promises more lines than its body has. */
const MALFORMED_COMMIT = [
  `commit ${SHA_B}`,
  "Author: Dev Example <dev@example.com>",
  "Date:   Tue Jan 6 10:00:00 2026 +0000",
  "",
  "    Tweak greeting",
  "",
  "diff --git a/src/greet.ts b/src/greet.ts",
  "index 1111111..2222222 100644",
  "--- a/src/greet.ts",
  "+++ b/src/greet.ts",
  "@@ -1,3 +1,3 @@",
  " export function greet(name: string): string {",
  "",
].join("\n");

describe("loadGitLogText", () => {
  it("builds a git-log-file feed with the git-log:<name> source description", () => {
    const result = loadGitLogText("history.log", SMALL_GIT_LOG);
    if (!result.ok) throw new Error(`expected ok, got ${result.error.kind}`);
    const { feed } = result;
    expect(feed.source).toBe("git-log-file");
    expect(feed.manifest.source).toBe("git-log:history.log");
    expect(feed.manifest.mode).toBe("deterministic");
    expect(feed.manifest.reels.length).toBeGreaterThan(0);
    expect(feed.issueCount).toBe(0);
    expect(feed.skippedCount).toBe(0);
    expect(validateReelFeed(feed.manifest)).toMatchObject({ ok: true });
  });

  it("returns no-commits for empty text", () => {
    const result = loadGitLogText("empty.log", "");
    expect(result).toEqual({ ok: false, error: { kind: "no-commits" } });
    if (!result.ok) expect(formatLoadError(result.error)).toEqual([NO_COMMITS_MESSAGE]);
  });

  it("returns no-commits for text without a commit header", () => {
    expect(loadGitLogText("notes.txt", "just some notes\n")).toEqual({
      ok: false,
      error: { kind: "no-commits" },
    });
  });

  it("reports Parse_Issues for a malformed hunk while still setting a feed", () => {
    const result = loadGitLogText("mixed.patch", `${SMALL_GIT_LOG}${MALFORMED_COMMIT}`);
    if (!result.ok) throw new Error(`expected ok, got ${result.error.kind}`);
    expect(result.feed.issueCount).toBeGreaterThan(0);
    expect(result.feed.source).toBe("git-log-file");
    expect(result.feed.manifest.source).toBe("git-log:mixed.patch");
  });
});
