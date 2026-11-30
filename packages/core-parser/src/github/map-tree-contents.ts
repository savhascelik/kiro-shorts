/**
 * Recursive-tree and contents payload mapping (Requirements 19.5–19.8).
 *
 * Tree input: the JSON body of
 * `GET /repos/{owner}/{repo}/git/trees/{ref}?recursive=1`.
 * Contents input: the JSON body of
 * `GET /repos/{owner}/{repo}/contents/{path}` for one file.
 *
 * Decisions:
 * - Tree: `tree` (array) is required. Each entry must be an object with
 *   string `path` and `type`; a malformed entry is skipped with an
 *   `invalid-github-payload` issue. Only `blob` entries whose Normalized_Path
 *   matches a Kiro_File pattern (`isKiroArtifactPath`, the same patterns
 *   `parseKiroArtifacts` uses) are returned, sorted in Code_Unit_Order. A
 *   `truncated: true` field adds a `tree-truncated` issue; the paths seen
 *   are still returned.
 * - Contents: `path` and `encoding` are required strings. An `encoding`
 *   other than `base64` (GitHub uses `none` for large files) excludes the
 *   file with an `invalid-encoding` Exclusion_Record before `content` is
 *   checked; otherwise `content` is a required string, decoded with
 *   `decodeBase64` (embedded line breaks ignored) then `decodeUtf8`. Either
 *   decode failure is also `invalid-encoding` (Requirement 19.7). Decoded
 *   text is returned as-is; CRLF handling is left to `parseKiroArtifacts`.
 *
 * Never throws (all reads go through `payload.ts`).
 */

import type { KiroFile } from "../kiro/types.js";
import { isKiroArtifactPath } from "../kiro/parse-artifacts.js";
import { normalizePath } from "../paths/normalize.js";
import { decodeBase64 } from "../util/base64.js";
import type { ExclusionRecord, ParseIssue } from "../util/result.js";
import { sortByCodeUnits } from "../util/sort.js";
import { decodeUtf8 } from "../util/utf8.js";
import { isRecord, own, payloadIssue, requireArray, requireString } from "./payload.js";

/** Result of `mapTreePayload`. */
export interface TreeMapResult {
  /** Kiro_File Normalized_Paths of `blob` entries, in Code_Unit_Order. */
  paths: string[];
  issues: ParseIssue[];
}

/** Result of `mapContentsPayload`; `file` is absent when the file is excluded or invalid. */
export interface ContentsMapResult {
  file?: KiroFile;
  exclusions: ExclusionRecord[];
  issues: ParseIssue[];
}

/**
 * Map a recursive tree payload to the Kiro_File paths it contains
 * (Requirement 19.5). Never throws.
 */
export function mapTreePayload(payload: unknown): TreeMapResult {
  const issues: ParseIssue[] = [];
  if (!isRecord(payload)) return { paths: [], issues: [payloadIssue("", "an object")] };
  const entries = requireArray(payload, "tree", "/tree", issues);
  const paths: string[] = [];
  (entries ?? []).forEach((entry, index) => {
    const base = `/tree/${index}`;
    if (!isRecord(entry)) {
      issues.push(payloadIssue(base, "an object"));
      return;
    }
    const path = requireString(entry, "path", `${base}/path`, issues);
    const type = requireString(entry, "type", `${base}/type`, issues);
    if (path === null || type !== "blob") return;
    const normalized = normalizePath(path);
    if (isKiroArtifactPath(normalized)) paths.push(normalized);
  });
  if (own(payload, "truncated") === true) {
    issues.push({
      code: "tree-truncated",
      message: "GitHub truncated the recursive tree; some Kiro_Files may be missing.",
    });
  }
  return { paths: sortByCodeUnits(paths), issues };
}

/**
 * Map a file contents payload to a Kiro_File (Requirements 19.6–19.8).
 * Never throws.
 */
export function mapContentsPayload(payload: unknown): ContentsMapResult {
  const issues: ParseIssue[] = [];
  if (!isRecord(payload)) {
    return { exclusions: [], issues: [payloadIssue("", "an object")] };
  }
  const rawPath = requireString(payload, "path", "/path", issues);
  const encoding = requireString(payload, "encoding", "/encoding", issues);
  if (rawPath === null || encoding === null) return { exclusions: [], issues };

  const path = normalizePath(rawPath);
  const excluded = (): ContentsMapResult => ({
    exclusions: [{ segmentKind: "kiro-file", path, reason: "invalid-encoding" }],
    issues,
  });
  if (encoding !== "base64") return excluded();
  const content = requireString(payload, "content", "/content", issues);
  if (content === null) return { exclusions: [], issues };

  const bytes = decodeBase64(content);
  if (!bytes.ok) return excluded();
  const text = decodeUtf8(bytes.bytes);
  if (!text.ok) return excluded();
  return { file: { path, content: text.text }, exclusions: [], issues };
}
