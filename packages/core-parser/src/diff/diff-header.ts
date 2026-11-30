/**
 * Path extraction from `diff --git` section header lines (Requirements 2.3, 7.5, 7.7).
 *
 * These helpers return raw (un-normalized) paths with git's `a/` / `b/`
 * prefixes removed and C-style quoting decoded. `parse-unified-diff.ts`
 * normalizes every path before storing it. Nothing here throws.
 */

import { isQuotedPath, unquotePath } from "./unquote-path.js";

/** The `/dev/null` placeholder git uses for the missing side of an add or delete. */
export const DEV_NULL = "/dev/null";

/** Old and new paths read from a `diff --git a/x b/y` line. */
export interface GitHeaderPaths {
  oldPath: string;
  newPath: string;
}

/** A `---` / `+++` path: `null` means the side is `/dev/null`. */
export type MarkerPath = { readonly path: string | null };

/** Remove `prefix` (e.g. `a/`) from the start of `path` when present. */
export function stripPrefix(path: string, prefix: string): string {
  return path.startsWith(prefix) ? path.slice(prefix.length) : path;
}

/**
 * Index just past the closing quote of a C-style quoted token that starts
 * at `s[start] === '"'`, or -1 when the token is unterminated.
 */
export function quotedTokenEnd(s: string, start: number): number {
  if (s.charAt(start) !== '"') return -1;
  let i = start + 1;
  while (i < s.length) {
    const ch = s.charAt(i);
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === '"') return i + 1;
    i += 1;
  }
  return -1;
}

/** Unquote a token when it is quoted, otherwise return it unchanged. */
function decodeToken(token: string): string {
  return isQuotedPath(token) ? unquotePath(token) : token;
}

/** Build the result, decoding quotes before stripping the `a/` / `b/` prefixes. */
function paths(oldRaw: string, newRaw: string): GitHeaderPaths {
  return {
    oldPath: stripPrefix(decodeToken(oldRaw), "a/"),
    newPath: stripPrefix(decodeToken(newRaw), "b/"),
  };
}

/**
 * Split the text after `diff --git ` into old and new paths.
 *
 * Handles every quoting combination git emits (`"a/x" "b/y"`, `a/x "b/y"`,
 * `"a/x" b/y`, `a/x b/y`). Unquoted paths may contain spaces, so an
 * unquoted pair is first split at its midpoint when both halves name the
 * same file (the common, non-rename case), then at the first ` b/`, then at
 * the first space. Returns `null` when no split is possible.
 */
export function splitGitHeader(rest: string): GitHeaderPaths | null {
  if (rest.startsWith('"')) {
    const end = quotedTokenEnd(rest, 0);
    if (end < 0 || rest.charAt(end) !== " ") return null;
    return paths(rest.slice(0, end), rest.slice(end + 1));
  }
  if (rest.endsWith('"')) {
    let idx = rest.indexOf(' "');
    while (idx >= 0) {
      if (quotedTokenEnd(rest, idx + 1) === rest.length) {
        return paths(rest.slice(0, idx), rest.slice(idx + 1));
      }
      idx = rest.indexOf(' "', idx + 1);
    }
  }
  if (rest.length % 2 === 1) {
    const half = (rest.length - 1) / 2;
    if (rest.charAt(half) === " ") {
      const split = paths(rest.slice(0, half), rest.slice(half + 1));
      if (split.oldPath === split.newPath) return split;
    }
  }
  const bIdx = rest.indexOf(" b/");
  if (bIdx >= 0) return paths(rest.slice(0, bIdx), rest.slice(bIdx + 1));
  const spaceIdx = rest.indexOf(" ");
  if (spaceIdx >= 0) return paths(rest.slice(0, spaceIdx), rest.slice(spaceIdx + 1));
  return null;
}

/**
 * Parse the value of a `--- ` or `+++ ` line (text after the marker).
 *
 * `/dev/null` (optionally followed by a tab and timestamp) yields
 * `{ path: null }`. A quoted value is decoded up to its closing quote. An
 * unquoted value is cut at its first tab, because git appends a tab after
 * names that contain spaces and never leaves a raw tab unquoted. `prefix`
 * (`a/` or `b/`) is stripped after decoding.
 */
export function parseMarkerPath(value: string, prefix: string): MarkerPath {
  if (value === DEV_NULL || value.startsWith(DEV_NULL + "\t")) return { path: null };
  if (value.startsWith('"')) {
    const end = quotedTokenEnd(value, 0);
    if (end > 0) return { path: stripPrefix(unquotePath(value.slice(0, end)), prefix) };
  }
  const tab = value.indexOf("\t");
  const raw = tab >= 0 ? value.slice(0, tab) : value;
  return { path: stripPrefix(raw, prefix) };
}

/** Binary-marker classification of a `Binary files A and B differ` line. */
export interface BinaryLine {
  readonly added: boolean;
  readonly deleted: boolean;
}

/**
 * Classify a `Binary files A and B differ` line (Requirement 7.6), or
 * return `null` when `line` is not one. `A` of `/dev/null` means the file
 * was added; `B` of `/dev/null` means it was deleted.
 */
export function parseBinaryLine(line: string): BinaryLine | null {
  const head = "Binary files ";
  const tail = " differ";
  if (!line.startsWith(head) || !line.endsWith(tail)) return null;
  const middle = line.slice(head.length, line.length - tail.length);
  return {
    added: middle.startsWith(DEV_NULL + " and "),
    deleted: middle.endsWith(" and " + DEV_NULL),
  };
}
