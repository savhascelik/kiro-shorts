/**
 * Small Markdown helpers shared by the Kiro artifact parsers.
 *
 * - `scanLines` splits LF text into lines and marks fenced code blocks, so
 *   structural matching never looks inside ``` / ~~~ fences.
 * - `parseHeading` recognizes ATX headings (`#` … `######`).
 * - `firstHeadingTitle` returns the text of the first `# ` heading (Req 14.6, 15.6).
 * - `extractSummary` returns the first plain paragraph, joined by single
 *   spaces and truncated past 280 code units (Req 15.7, 15.8).
 *
 * Input is expected to be LF-normalized by the caller. Nothing here throws.
 */

/** Maximum summary length, in UTF-16 code units, before truncation applies. */
export const SUMMARY_MAX_LENGTH = 280;

/** Code units kept from the paragraph when truncating, before the ellipsis. */
const SUMMARY_KEEP_LENGTH = SUMMARY_MAX_LENGTH - 1;

const ELLIPSIS = "\u2026";

/** One source line plus whether it belongs to a fenced code block. */
export interface MdLine {
  /** The line text without the trailing LF. */
  text: string;
  /** 1-based line number. */
  line: number;
  /** True for fence delimiters and every line between them. */
  fenced: boolean;
}

/** An ATX heading: level 1–6 and its trimmed text. */
export interface MdHeading {
  level: number;
  text: string;
}

const HEADING_RE = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})/;
const LIST_ITEM_RE = /^[ \t]*(?:[-*+]|[0-9]+[.)])(?:[ \t]|$)/;
const THEMATIC_BREAK_RE = /^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/;

/** Split text on LF and mark fenced code block lines. */
export function scanLines(text: string): MdLine[] {
  const raw = text.split("\n");
  const out: MdLine[] = [];
  let fenceChar = "";
  let fenceLength = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const lineText = raw[i] ?? "";
    if (fenceLength > 0) {
      out.push({ text: lineText, line: i + 1, fenced: true });
      if (isClosingFence(lineText, fenceChar, fenceLength)) {
        fenceChar = "";
        fenceLength = 0;
      }
      continue;
    }
    const open = FENCE_RE.exec(lineText);
    const marker = open?.[1];
    if (marker !== undefined) {
      fenceChar = marker.charAt(0);
      fenceLength = marker.length;
      out.push({ text: lineText, line: i + 1, fenced: true });
      continue;
    }
    out.push({ text: lineText, line: i + 1, fenced: false });
  }
  return out;
}

function isClosingFence(line: string, char: string, minLength: number): boolean {
  const trimmed = line.trim();
  if (trimmed.length < minLength) return false;
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed.charAt(i) !== char) return false;
  }
  return line.length - line.trimStart().length <= 3;
}

/** Parse an ATX heading line, or return undefined. */
export function parseHeading(line: string): MdHeading | undefined {
  const match = HEADING_RE.exec(line);
  const hashes = match?.[1];
  if (match === null || hashes === undefined) return undefined;
  return { level: hashes.length, text: (match[2] ?? "").trim() };
}

/** True when a line is blank (only spaces or tabs). */
export function isBlank(line: string): boolean {
  return line.trim().length === 0;
}

/** True for a bullet or ordered list item line. */
export function isListItem(line: string): boolean {
  return LIST_ITEM_RE.test(line);
}

/** True for a table row (first non-space character is `|`). */
export function isTableRow(line: string): boolean {
  return line.trimStart().startsWith("|");
}

/** True for a thematic break such as `---` or `***`. */
export function isThematicBreak(line: string): boolean {
  return THEMATIC_BREAK_RE.test(line);
}

/** Text of the first level-1 heading with non-empty text, or undefined. */
export function firstHeadingTitle(text: string): string | undefined {
  for (const entry of scanLines(text)) {
    if (entry.fenced) continue;
    const heading = parseHeading(entry.text);
    if (heading !== undefined && heading.level === 1 && heading.text.length > 0) {
      return heading.text;
    }
  }
  return undefined;
}

/**
 * The first paragraph that is not a heading, list item, table row, or fenced
 * code block, with its lines trimmed and joined by single spaces, then
 * truncated by `truncateSummary`. Returns "" when no such paragraph exists.
 */
export function extractSummary(text: string): string {
  const lines = scanLines(text);
  // While true, the current blank-line-delimited block began as a list item
  // or table, so lazy continuation lines belong to it and are not prose.
  let inStructuredBlock = false;
  const paragraph: string[] = [];
  for (const entry of lines) {
    const line = entry.text;
    const structural =
      entry.fenced ||
      parseHeading(line) !== undefined ||
      isThematicBreak(line) ||
      isListItem(line) ||
      isTableRow(line);
    if (paragraph.length > 0 && (structural || isBlank(line))) break;
    if (isBlank(line)) {
      inStructuredBlock = false;
      continue;
    }
    if (structural) {
      inStructuredBlock = isListItem(line) || isTableRow(line);
      continue;
    }
    if (inStructuredBlock) continue;
    paragraph.push(line.trim());
  }
  return truncateSummary(paragraph.join(" "));
}

/**
 * Truncate text longer than 280 UTF-16 code units to 279 code units plus `…`,
 * dropping a trailing high surrogate so no surrogate pair is split.
 */
export function truncateSummary(text: string): string {
  if (text.length <= SUMMARY_MAX_LENGTH) return text;
  let end = SUMMARY_KEEP_LENGTH;
  const last = text.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) end -= 1;
  return text.slice(0, end) + ELLIPSIS;
}
