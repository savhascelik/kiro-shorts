/**
 * Front-matter YAML subset parser and printer (Requirement 13, D6).
 *
 * Grammar, line by line:
 * - An optional leading UTF-8 BOM is removed. Line 1 must be exactly `---`;
 *   the block ends at the next line that is exactly `---` (13.1).
 * - Inside, blank lines (spaces/tabs only) and lines whose first non-blank
 *   character is `#` are skipped. Every other line is `key: value` with `key`
 *   matching `[A-Za-z_][A-Za-z0-9_-]*`, then `:`, then spaces/tabs and the
 *   value, or nothing (`key:` is the empty string). Values are trimmed of
 *   spaces/tabs and read as `true`/`false`, a `"double"` string (escapes
 *   `\\ \" \n \r \t \uXXXX`), a `'single'` string (`''` is a quote), a flow
 *   sequence `[a, "b", 'c']` of plain or quoted strings, or else a plain
 *   scalar taken verbatim. There are no inline comments (13.2).
 *
 * CRLF: lines are split on `\n` and one trailing `\r` per line is ignored, so
 * `---\r` is a delimiter. The body is the text after the closing delimiter's
 * line break, returned verbatim (CRLF preserved).
 *
 * Results and issues (code `invalid-front-matter`, 1-based `line`):
 * - No leading `---`: empty record, body = full text minus any BOM (13.3).
 * - No closing `---`: one issue at line 1, empty record, body = full text
 *   minus any BOM (13.4).
 * - A malformed line is skipped with an issue at that line; a duplicate key
 *   keeps the first value with an issue at the duplicate line (13.4). The
 *   remaining entries and the body after the closing `---` are still returned.
 *
 * The returned record has a null prototype, so keys such as `__proto__` or
 * `constructor` are ordinary own properties. Never throws.
 */

import type { ParseIssue } from "../util/result.js";

/** One front-matter value: a string, a boolean, or a list of strings. */
export type FrontMatterValue = string | boolean | string[];

/** Parsed front matter, keyed in source (insertion) order. */
export type FrontMatter = Record<string, FrontMatterValue>;

/** Output of `parseFrontMatter`. */
export interface FrontMatterResult {
  frontMatter: FrontMatter;
  body: string;
  issues: ParseIssue[];
}

const BOM = "\uFEFF";
const DELIMITER = "---";
const ISSUE_CODE = "invalid-front-matter";
const KEY = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const KEY_LINE = /^([A-Za-z_][A-Za-z0-9_-]*):(?:[ \t]+([\s\S]*))?$/;
const HEX4 = /^[0-9A-Fa-f]{4}$/;
/** Strings the printer may emit unquoted; everything else is double-quoted. */
const PLAIN_SAFE = /^[A-Za-z0-9_./(](?:[A-Za-z0-9_./()+ -]*[A-Za-z0-9_./()+-])?$/;
/** Words other YAML readers treat as non-strings; always quoted on print. */
const RESERVED = /^(?:true|false|yes|no|on|off|null)$/i;

/** Double-quoted escapes read by the parser, and their inverse for the printer. */
const DOUBLE_ESCAPES: Readonly<Record<string, string>> = { "\\": "\\", '"': '"', n: "\n", r: "\r", t: "\t" };
const PRINT_ESCAPES: Readonly<Record<string, string>> = { "\\": "\\\\", '"': '\\"', "\n": "\\n", "\r": "\\r", "\t": "\\t" };

/** Remove spaces and tabs from both ends. */
const trimBlank = (s: string): string => s.replace(/^[ \t]+|[ \t]+$/g, "");
/** Strip one trailing `\r` (CRLF input). */
const stripCr = (line: string): string => (line.endsWith("\r") ? line.slice(0, -1) : line);
const issue = (line: number, message: string): ParseIssue => ({ code: ISSUE_CODE, message, line });

/** Read a quoted string starting at `s[i]`; `end` is the index after the closing quote. */
function readQuoted(s: string, i: number): { value: string; end: number } | undefined {
  const quote = s.charAt(i);
  let out = "";
  let j = i + 1;
  while (j < s.length) {
    const ch = s.charAt(j);
    if (quote === "'") {
      if (ch !== "'") {
        out += ch;
        j += 1;
      } else if (s.charAt(j + 1) === "'") {
        out += "'";
        j += 2;
      } else {
        return { value: out, end: j + 1 };
      }
      continue;
    }
    if (ch === '"') return { value: out, end: j + 1 };
    if (ch !== "\\") {
      out += ch;
      j += 1;
      continue;
    }
    const next = s.charAt(j + 1);
    if (next === "u") {
      const hex = s.slice(j + 2, j + 6);
      if (!HEX4.test(hex)) return undefined;
      out += String.fromCharCode(Number.parseInt(hex, 16));
      j += 6;
      continue;
    }
    const simple = DOUBLE_ESCAPES[next];
    if (simple === undefined) return undefined;
    out += simple;
    j += 2;
  }
  return undefined;
}

/** Parse `[a, "b", 'c']`; `undefined` when malformed. */
function parseSequence(raw: string): string[] | undefined {
  if (!raw.endsWith("]")) return undefined;
  const inner = raw.slice(1, -1);
  const items: string[] = [];
  if (trimBlank(inner) === "") return items;
  let pos = 0;
  for (;;) {
    while (inner.charAt(pos) === " " || inner.charAt(pos) === "\t") pos += 1;
    const ch = inner.charAt(pos);
    if (ch === '"' || ch === "'") {
      const quoted = readQuoted(inner, pos);
      if (quoted === undefined) return undefined;
      items.push(quoted.value);
      pos = quoted.end;
      while (inner.charAt(pos) === " " || inner.charAt(pos) === "\t") pos += 1;
    } else {
      const comma = inner.indexOf(",", pos);
      const stop = comma === -1 ? inner.length : comma;
      const item = trimBlank(inner.slice(pos, stop));
      if (item === "" || /[[\]{}]/.test(item)) return undefined;
      items.push(item);
      pos = stop;
    }
    if (pos >= inner.length) return items;
    if (inner.charAt(pos) !== ",") return undefined;
    pos += 1;
  }
}

/** Parse one trimmed value; `undefined` when malformed. */
function parseValue(raw: string): FrontMatterValue | undefined {
  if (raw === "true") return true;
  if (raw === "false") return false;
  const first = raw.charAt(0);
  if (first === '"' || first === "'") {
    const quoted = readQuoted(raw, 0);
    return quoted !== undefined && quoted.end === raw.length ? quoted.value : undefined;
  }
  if (first === "[") return parseSequence(raw);
  if (first === "{") return undefined;
  return raw;
}

/** Parse leading front matter from Markdown text (Requirement 13.1–13.4). */
export function parseFrontMatter(markdown: string): FrontMatterResult {
  const frontMatter = Object.create(null) as FrontMatter;
  const issues: ParseIssue[] = [];
  const text = markdown.startsWith(BOM) ? markdown.slice(BOM.length) : markdown;
  const lineEnd = (from: number): number => {
    const nl = text.indexOf("\n", from);
    return nl === -1 ? text.length : nl;
  };
  const firstEnd = lineEnd(0);
  if (stripCr(text.slice(0, firstEnd)) !== DELIMITER) return { frontMatter, body: text, issues };
  const entries: { line: number; text: string }[] = [];
  let pos = firstEnd + 1;
  let lineNo = 1;
  let bodyStart = -1;
  while (pos <= text.length && bodyStart === -1) {
    const end = lineEnd(pos);
    const line = stripCr(text.slice(pos, end));
    lineNo += 1;
    if (line === DELIMITER) bodyStart = Math.min(end + 1, text.length);
    else entries.push({ line: lineNo, text: line });
    pos = end + 1;
  }
  if (bodyStart === -1) {
    issues.push(issue(1, "Front matter has no closing --- line"));
    return { frontMatter: Object.create(null) as FrontMatter, body: text, issues };
  }
  for (const entry of entries) {
    const trimmed = trimBlank(entry.text);
    if (trimmed === "" || trimmed.startsWith("#")) continue;
    const match = KEY_LINE.exec(entry.text);
    const key = match?.[1];
    const value = match === null ? undefined : parseValue(trimBlank(match[2] ?? ""));
    if (key === undefined || value === undefined) {
      issues.push(issue(entry.line, "Malformed front-matter line"));
    } else if (key in frontMatter) {
      issues.push(issue(entry.line, `Duplicate front-matter key "${key}"`));
    } else {
      frontMatter[key] = value;
    }
  }
  return { frontMatter, body: text.slice(bodyStart), issues };
}

/** Double-quote `s`, escaping `\`, `"`, and control/line-separator characters. */
function quote(s: string): string {
  const escaped = s.replace(/[\\"\n\r\t\u0000-\u001f\u007f\u2028\u2029]/g, (ch) => {
    const simple = PRINT_ESCAPES[ch];
    return simple ?? `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`;
  });
  return `"${escaped}"`;
}

/** Print a string plain when that reads back unchanged and unambiguously, else quoted. */
function printString(s: string): string {
  return PLAIN_SAFE.test(s) && !RESERVED.test(s) ? s : quote(s);
}

function printValue(value: unknown): string | undefined {
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "string") return printString(value);
  if (!Array.isArray(value)) return undefined;
  const items: string[] = [];
  for (const item of value as unknown[]) {
    if (typeof item !== "string") return undefined;
    items.push(printString(item));
  }
  return `[${items.join(", ")}]`;
}

/**
 * Print a front-matter block (Requirement 13.5): `---`, one `key: value` line
 * per entry in insertion order, `---`, each line ending in `\n`, so
 * `printFrontMatter(fm) + body` is a complete document.
 *
 * A record is valid for the round-trip (13.6) when every key matches
 * `[A-Za-z_][A-Za-z0-9_-]*` and every value is a string, a boolean, or an
 * array of strings; any string content is allowed (escaped as needed).
 * Entries with an invalid key or value are omitted. Never throws.
 */
export function printFrontMatter(fm: FrontMatter): string {
  const lines = [DELIMITER];
  if (typeof fm === "object" && fm !== null) {
    for (const key of Object.keys(fm)) {
      if (!KEY.test(key)) continue;
      const text = printValue(fm[key]);
      if (text !== undefined) lines.push(`${key}: ${text}`);
    }
  }
  lines.push(DELIMITER);
  return `${lines.join("\n")}\n`;
}
