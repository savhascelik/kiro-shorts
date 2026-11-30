/**
 * `git log -p` splitting (Requirement 8).
 *
 * The input is split into commit blocks at every `commit <40 hex>` line
 * (optionally followed by ` (decoration)`). Each block has three regions:
 *
 * 1. Header fields (`Author:`, `Date:`, `Merge:`, others ignored), up to the
 *    first blank, four-space-indented, or `diff --git` line.
 * 2. The message: the contiguous run of blank and four-space-indented lines
 *    that follows. Each line loses its four-space indent; leading and
 *    trailing blank lines are dropped (Requirement 8.3).
 * 3. The diff: from the first `diff --git` line to the end of the block,
 *    parsed with the `parseUnifiedDiff` rules via `parseDiffLines`
 *    (Requirement 8.4). Issue lines stay 1-based in the original input.
 *
 * Dates are stored as the raw trimmed string, never parsed (Requirement 8.6).
 * Nothing here throws (Requirement 1.7).
 */

import type { ParseIssue } from "../util/result.js";
import { parseDiffLines } from "./parse-unified-diff.js";
import { splitDiffLines } from "./split-lines.js";
import type { FileDiff, GitLogParseResult, ParsedCommit } from "./types.js";

/** `commit <40 hex>` with an optional ` (decoration)` (Requirement 8.1). */
const COMMIT_HEADER = /^commit ([0-9a-fA-F]{40})(?: \(.*\))?$/;

/** `Name <email>` inside an `Author:` value. */
const NAME_EMAIL = /^(.*?)\s*<([^<>]*)>$/;

/** Message lines are indented by exactly this prefix in `git log` output. */
const MESSAGE_INDENT = "    ";

/** Prefix of a file section inside the diff region. */
const DIFF_START = "diff --git ";

/** True for an empty or whitespace-only line. */
function isBlank(line: string): boolean {
  return line.trim() === "";
}

/** Header fields read from one commit block. */
interface CommitHeader {
  hasAuthor: boolean;
  authorName: string;
  authorEmail: string;
  authorDate: string;
  parentShas: string[];
}

/** Split an `Author:` value into name and email (email empty when absent). */
function parseAuthor(value: string): { name: string; email: string } {
  const trimmed = value.trim();
  const match = NAME_EMAIL.exec(trimmed);
  if (match === null) return { name: trimmed, email: "" };
  return { name: (match[1] ?? "").trim(), email: (match[2] ?? "").trim() };
}

/** Apply one header line to `header`; unknown fields are ignored. */
function readHeaderField(line: string, header: CommitHeader): void {
  if (line.startsWith("Author:") && !header.hasAuthor) {
    const { name, email } = parseAuthor(line.slice("Author:".length));
    header.hasAuthor = true;
    header.authorName = name;
    header.authorEmail = email;
  } else if (line.startsWith("Date:")) {
    header.authorDate = line.slice("Date:".length).trim();
  } else if (line.startsWith("Merge:")) {
    header.parentShas = line
      .slice("Merge:".length)
      .split(/\s+/)
      .filter((sha) => sha !== "");
  }
}

/** True when `line` ends the header region of a commit block. */
function endsHeader(line: string): boolean {
  return line === "" || line.startsWith(MESSAGE_INDENT) || line.startsWith(DIFF_START);
}

/** De-indent message lines and drop leading/trailing blank lines (Requirement 8.3). */
function buildMessage(raw: readonly string[]): string {
  const lines = raw.map((line) =>
    line.startsWith(MESSAGE_INDENT) ? line.slice(MESSAGE_INDENT.length) : "",
  );
  let first = 0;
  let last = lines.length;
  while (first < last && isBlank(lines[first] ?? "")) first += 1;
  while (last > first && isBlank(lines[last - 1] ?? "")) last -= 1;
  return lines.slice(first, last).join("\n");
}

/**
 * Parse the diff region `lines[start, end)` and shift issue lines by
 * `start` so they are 1-based in the whole input.
 */
function parseDiffRegion(
  lines: readonly string[],
  start: number,
  end: number,
  issues: ParseIssue[],
): FileDiff[] {
  let stop = end;
  // Trailing empty lines separate commits; they are not diff content.
  while (stop > start && lines[stop - 1] === "") stop -= 1;
  if (stop <= start) return [];
  const result = parseDiffLines(lines.slice(start, stop), start);
  issues.push(...result.issues);
  return result.files;
}

/** Parse one commit block `lines[start, end)`; `lines[start]` is its header. */
function parseCommitBlock(
  lines: readonly string[],
  start: number,
  end: number,
  sha: string,
  issues: ParseIssue[],
): ParsedCommit {
  const header: CommitHeader = {
    hasAuthor: false,
    authorName: "",
    authorEmail: "",
    authorDate: "",
    parentShas: [],
  };
  let i = start + 1;
  while (i < end && !endsHeader(lines[i] ?? "")) {
    readHeaderField(lines[i] ?? "", header);
    i += 1;
  }
  if (!header.hasAuthor) {
    issues.push({
      code: "missing-author",
      message: `Commit ${sha} has no Author line`,
      line: start + 1,
    });
  }

  const messageStart = i;
  while (i < end) {
    const line = lines[i] ?? "";
    if (!(isBlank(line) || line.startsWith(MESSAGE_INDENT))) break;
    i += 1;
  }
  const message = buildMessage(lines.slice(messageStart, i));

  while (i < end && !(lines[i] ?? "").startsWith(DIFF_START)) i += 1;
  const files = parseDiffRegion(lines, i, end, issues);

  return {
    sha,
    parentShas: header.parentShas,
    authorName: header.authorName,
    authorEmail: header.authorEmail,
    authorDate: header.authorDate,
    message,
    files,
  };
}

/**
 * Split `git log -p` output into Parsed_Commits in input order
 * (Requirement 8). Text before the first commit header is ignored. Line
 * endings are normalized by `splitDiffLines`, exactly as in
 * `parseUnifiedDiff` (Requirement 7.1).
 */
export function parseGitLog(text: string): GitLogParseResult {
  const lines = splitDiffLines(text);
  const starts: { index: number; sha: string }[] = [];
  lines.forEach((line, index) => {
    const match = COMMIT_HEADER.exec(line);
    if (match !== null) starts.push({ index, sha: match[1] ?? "" });
  });

  const commits: ParsedCommit[] = [];
  const issues: ParseIssue[] = [];
  starts.forEach((entry, n) => {
    const end = starts[n + 1]?.index ?? lines.length;
    commits.push(parseCommitBlock(lines, entry.index, end, entry.sha, issues));
  });
  return { commits, issues };
}
