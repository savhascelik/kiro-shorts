/**
 * GitHub REST API request path builders (Requirement 19.1).
 *
 * These only build strings; core-parser makes no network calls. The caller
 * prefixes the API origin (`https://api.github.com`) and performs the request.
 *
 * Encoding: every owner, repo, ref, and file-path segment is percent-encoded
 * as UTF-8, leaving only the RFC 3986 unreserved characters
 * (`A-Z a-z 0-9 - . _ ~`) as-is, so `/`, `?`, `#`, `%`, and spaces inside a
 * value can never change the request route. File paths keep their `/`
 * separators: the path is normalized (`normalizePath`), split on `/`, empty
 * segments are dropped, and each segment is encoded on its own.
 *
 * The encoder is hand-written instead of `encodeURIComponent`, which throws
 * on lone surrogates; `encodeUtf8` maps those to U+FFFD, so these builders
 * never throw. A non-string argument at runtime is treated as `""`.
 * An omitted or empty optional `ref` omits its query parameter.
 */

import { normalizePath } from "../paths/normalize.js";
import { encodeUtf8 } from "../util/utf8.js";

const HEX = "0123456789ABCDEF";

/** True for an RFC 3986 unreserved byte. */
function isUnreserved(byte: number): boolean {
  return (
    (byte >= 0x41 && byte <= 0x5a) || // A-Z
    (byte >= 0x61 && byte <= 0x7a) || // a-z
    (byte >= 0x30 && byte <= 0x39) || // 0-9
    byte === 0x2d || // -
    byte === 0x2e || // .
    byte === 0x5f || // _
    byte === 0x7e // ~
  );
}

/** Coerce a runtime value to a string without calling into it. */
function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Percent-encode one path segment or query value (uppercase hex). */
export function encodeSegment(value: string): string {
  let out = "";
  for (const byte of encodeUtf8(asString(value))) {
    if (isUnreserved(byte)) out += String.fromCharCode(byte);
    else out += "%" + HEX.charAt(byte >> 4) + HEX.charAt(byte & 0x0f);
  }
  return out;
}

/** `/repos/{owner}/{repo}` with both segments encoded. */
function repoBase(owner: string, repo: string): string {
  return `/repos/${encodeSegment(owner)}/${encodeSegment(repo)}`;
}

/** `?{name}={encoded ref}` when `ref` is a non-empty string, else `""`. */
function refQuery(name: string, ref: string | undefined): string {
  const value = asString(ref);
  return value === "" ? "" : `?${name}=${encodeSegment(value)}`;
}

/**
 * List commits: `GET /repos/{owner}/{repo}/commits[?sha={ref}]`.
 */
export function commitsPath(owner: string, repo: string, ref?: string): string {
  return `${repoBase(owner, repo)}/commits${refQuery("sha", ref)}`;
}

/** Get one commit: `GET /repos/{owner}/{repo}/commits/{ref}`. */
export function commitPath(owner: string, repo: string, ref: string): string {
  return `${repoBase(owner, repo)}/commits/${encodeSegment(ref)}`;
}

/** Recursive tree: `GET /repos/{owner}/{repo}/git/trees/{ref}?recursive=1`. */
export function treePath(owner: string, repo: string, ref: string): string {
  return `${repoBase(owner, repo)}/git/trees/${encodeSegment(ref)}?recursive=1`;
}

/**
 * File contents: `GET /repos/{owner}/{repo}/contents/{path}[?ref={ref}]`,
 * with each Normalized_Path segment encoded and `/` separators kept.
 */
export function contentsPath(
  owner: string,
  repo: string,
  filePath: string,
  ref?: string,
): string {
  const segments = normalizePath(asString(filePath))
    .split("/")
    .filter((segment) => segment !== "")
    .map(encodeSegment);
  return `${repoBase(owner, repo)}/contents/${segments.join("/")}${refQuery("ref", ref)}`;
}
