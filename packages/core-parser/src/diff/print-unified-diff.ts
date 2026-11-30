/**
 * Unified diff printer (Requirement 9).
 *
 * Round-trip partner of `parseUnifiedDiff`: for every valid File_Diff list,
 * `parseUnifiedDiff(printUnifiedDiff(files)).files` deeply equals `files`
 * (Requirement 9.2). Each File_Diff becomes one section:
 *
 *   diff --git a/<old> b/<new>
 *   new file mode 100644 | deleted file mode 100644      (added / deleted)
 *   rename from <old> / rename to <new>                 (renamed)
 *   --- a/<old> | /dev/null
 *   +++ b/<new> | /dev/null
 *   Binary files a/<old> and b/<new> differ             (isBinary, no hunks)
 *   @@ -a,b +c,d @@[ heading]                           (per Hunk)
 *   <prefix><text>  [\ No newline at end of file]       (per Hunk_Line)
 *
 * Notes on the parser model this mirrors:
 * - `added`/`deleted` store the real path on both sides; the missing side is
 *   printed as `/dev/null` from `status`.
 * - `---`/`+++` are printed for binary sections too, so their paths never
 *   depend on splitting the `diff --git` line. The `Binary files` line comes
 *   last in the header because the parser stops reading the header there.
 * - Paths containing a space, `"`, `\`, a control character, or non-ASCII
 *   are C-style quoted (non-ASCII as octal UTF-8 bytes, as git does). Spaces
 *   are quoted too, unlike git, so no line needs git's trailing-tab rule.
 * - Counts are always printed explicitly; `patchUnavailable` is not printed.
 *
 * Output uses LF line endings and ends with `\n` unless `files` is empty.
 * Nothing here throws.
 */

import { DEV_NULL } from "./diff-header.js";
import type { FileDiff, Hunk, HunkLine, LineKind } from "./types.js";

/** Marker git prints after a line that has no trailing newline. */
const NO_NEWLINE_MARKER = "\\ No newline at end of file";

/** Mode used for synthesized `new file mode` / `deleted file mode` lines. */
const FILE_MODE = "100644";

/** Prefix character for each Hunk_Line kind. */
const LINE_PREFIX: Readonly<Record<LineKind, string>> = {
  context: " ",
  add: "+",
  delete: "-",
};

/** Escapes for characters git writes as a backslash and one letter. */
const NAMED_ESCAPES: Readonly<Record<string, string>> = {
  "\\": "\\\\",
  '"': '\\"',
  "\t": "\\t",
  "\n": "\\n",
  "\x07": "\\a",
  "\b": "\\b",
  "\f": "\\f",
  "\r": "\\r",
  "\v": "\\v",
};

/** True when `code` is a UTF-16 surrogate unit (only reachable when unpaired). */
function isSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdfff;
}

/** True when `path` must be quoted to survive the parser unchanged. */
function needsQuoting(path: string): boolean {
  for (let i = 0; i < path.length; i += 1) {
    const code = path.charCodeAt(i);
    if (code <= 0x20 || code >= 0x7f || code === 0x22 || code === 0x5c) return true;
  }
  return false;
}

/** Three-digit octal escape for one byte. */
function octalByte(byte: number): string {
  return "\\" + byte.toString(8).padStart(3, "0");
}

/** UTF-8 bytes of one code point in `0x80..0x10FFFF` (non-surrogate). */
function utf8Bytes(cp: number): number[] {
  if (cp < 0x800) return [0xc0 | (cp >> 6), 0x80 | (cp & 0x3f)];
  if (cp < 0x10000) {
    return [0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f)];
  }
  return [
    0xf0 | (cp >> 18),
    0x80 | ((cp >> 12) & 0x3f),
    0x80 | ((cp >> 6) & 0x3f),
    0x80 | (cp & 0x3f),
  ];
}

/** Escape one character (code point) for the body of a quoted path. */
function escapeChar(char: string): string {
  const named = NAMED_ESCAPES[char];
  if (named !== undefined) return named;
  const cp = char.codePointAt(0) ?? 0;
  if (cp < 0x20 || cp === 0x7f) return octalByte(cp);
  if (cp < 0x7f) return char;
  // A lone surrogate has no UTF-8 form; the parser passes raw characters
  // inside quotes through unchanged, so emit it as-is.
  if (isSurrogate(cp)) return char;
  return utf8Bytes(cp).map(octalByte).join("");
}

/** C-style quote `path` (including its prefix) when needed. */
function quotePath(path: string): string {
  if (!needsQuoting(path)) return path;
  let body = "";
  for (const char of path) body += escapeChar(char);
  return '"' + body + '"';
}

/** `prefix + path`, quoted as one token when needed (git quotes the prefix too). */
function sidePath(prefix: string, path: string): string {
  return quotePath(prefix + path);
}

/** Old-side path token: `/dev/null` for added files, else `a/<old>`. */
function oldSide(file: FileDiff): string {
  return file.status === "added" ? DEV_NULL : sidePath("a/", file.oldPath);
}

/** New-side path token: `/dev/null` for deleted files, else `b/<new>`. */
function newSide(file: FileDiff): string {
  return file.status === "deleted" ? DEV_NULL : sidePath("b/", file.newPath);
}

/** Header lines of one section, through `---`/`+++` and any binary marker. */
function headerLines(file: FileDiff): string[] {
  const out = [`diff --git ${sidePath("a/", file.oldPath)} ${sidePath("b/", file.newPath)}`];
  if (file.status === "added") out.push(`new file mode ${FILE_MODE}`);
  if (file.status === "deleted") out.push(`deleted file mode ${FILE_MODE}`);
  if (file.status === "renamed") {
    out.push(`rename from ${quotePath(file.oldPath)}`);
    out.push(`rename to ${quotePath(file.newPath)}`);
  }
  const minus = oldSide(file);
  const plus = newSide(file);
  out.push(`--- ${minus}`, `+++ ${plus}`);
  if (file.isBinary) out.push(`Binary files ${minus} and ${plus} differ`);
  return out;
}

/** `@@ -a,b +c,d @@[ heading]`; the heading space mirrors `parseHunkHeader`. */
function hunkHeader(hunk: Hunk): string {
  const base = `@@ -${hunk.oldStart},${hunk.oldCount} +${hunk.newStart},${hunk.newCount} @@`;
  return hunk.heading === "" ? base : `${base} ${hunk.heading}`;
}

/** One Hunk_Line plus its no-newline marker when recorded. */
function hunkLineText(line: HunkLine, out: string[]): void {
  out.push(LINE_PREFIX[line.kind] + line.text);
  if (line.noNewlineAtEof === true) out.push(NO_NEWLINE_MARKER);
}

/** All lines of one File_Diff section. Binary sections print no hunks. */
function sectionLines(file: FileDiff): string[] {
  const out = headerLines(file);
  if (file.isBinary) return out;
  for (const hunk of file.hunks) {
    out.push(hunkHeader(hunk));
    for (const line of hunk.lines) hunkLineText(line, out);
  }
  return out;
}

/**
 * Format File_Diffs as unified diff text with LF line endings
 * (Requirement 9.1). Returns `""` for an empty list. Never throws.
 */
export function printUnifiedDiff(files: FileDiff[]): string {
  let text = "";
  for (const file of files) {
    for (const line of sectionLines(file)) text += line + "\n";
  }
  return text;
}
