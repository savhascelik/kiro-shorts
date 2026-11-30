/**
 * Noise filter (Requirement 10, decisions D1/D2).
 *
 * Classifies Normalized_Paths as Noisy_Files so lockfiles, build output,
 * minified bundles, and secret env files are skipped when building reels.
 * Every rule except the `.env` rule is case-sensitive, matching git path
 * semantics (D2).
 */

import { basename, normalizePath } from "../paths/normalize.js";
import type { FileDiff } from "./types.js";

/** Lockfile Basenames that are noisy at any depth (Requirement 10.1). */
const LOCKFILE_NAMES: ReadonlySet<string> = new Set([
  "pnpm-lock.yaml",
  "package-lock.json",
]);

/** Directory segment that marks build output (Requirement 10.2). */
const DIST_SEGMENT = "dist";

/** Basename suffix that marks a minified bundle (Requirement 10.3). */
const MINIFIED_SUFFIX = ".min.js";

/** Returns true when any directory segment (not the Basename) is `dist`. */
function hasDistSegment(normalized: string): boolean {
  const segments = normalized.split("/");
  // The last segment is the Basename and never counts as a directory.
  for (let i = 0; i < segments.length - 1; i++) {
    if (segments[i] === DIST_SEGMENT) return true;
  }
  return false;
}

/**
 * Returns true when the Basename starts with `.env` case-insensitively,
 * except `.env.example` (D1, Requirement 10.4).
 */
function isNoisyEnvName(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.startsWith(".env") && lower !== ".env.example";
}

/**
 * Returns true when `path` is a Noisy_File (Requirement 10.1–10.5).
 * The path is normalized first (Requirement 10.7).
 */
export function isNoisyPath(path: string): boolean {
  const normalized = normalizePath(path);
  const name = basename(normalized);
  if (LOCKFILE_NAMES.has(name)) return true;
  if (hasDistSegment(normalized)) return true;
  if (name.endsWith(MINIFIED_SUFFIX)) return true;
  if (isNoisyEnvName(name)) return true;
  return false;
}

/**
 * Returns true when either side of a File_Diff is a Noisy_File, so the
 * File_Diff is excluded from window building and scoring (Requirement 10.6).
 */
export function isNoisyFileDiff(fileDiff: FileDiff): boolean {
  return isNoisyPath(fileDiff.oldPath) || isNoisyPath(fileDiff.newPath);
}
