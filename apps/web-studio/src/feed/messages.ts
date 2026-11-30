/**
 * Fixed user-facing strings (design: Messages table).
 *
 * The only interpolated values are counts, HTTP status numbers, error codes,
 * JSON Pointer paths, and Kind_Labels. No message includes a
 * `ParseIssue.message`, a `ValidationError.message`, an
 * `ExclusionRecord.path` or `reason`, or raw URL input (Requirement 11.3).
 */
import type { RepoUrlErrorCode } from "@kiro-shorts/core-parser";
import type { LoadError } from "./types";

/** Inline URL field messages per `parsePublicRepoUrl` error code (Requirement 9.3). */
export const REPO_URL_ERROR_MESSAGES: Readonly<Record<RepoUrlErrorCode, string>> =
  Object.freeze({
    "too-long": "The URL is too long.",
    "unsupported-scheme": "Use an https:// GitHub URL.",
    "credentials-not-allowed": "Remove the username or password from the URL.",
    "unsupported-host": "Only github.com repository URLs are supported.",
    "invalid-repo-path": "Use a URL like https://github.com/owner/repo.",
  });

export const REPO_NOT_FOUND_MESSAGE = "Repository not found or not public";
export const RATE_LIMITED_MESSAGE = "GitHub rate limit reached, try again later";
export const NETWORK_ERROR_MESSAGE = "Network error, check your connection";
export const FILE_TOO_LARGE_MESSAGE = "File is larger than 5 MB";
export const FILE_READ_FAILED_MESSAGE = "The file could not be read.";
export const NO_COMMITS_MESSAGE = "No commits found. Create the file with git log -p.";
export const EMPTY_GITHUB_FEED_MESSAGE = "No reels could be built from this repository";
export const RENDER_ERROR_MESSAGE = "This reel could not be rendered";
export const PREPARING_CODE_MESSAGE = "Preparing code…";

/** How many Validation_Errors `formatLoadError` lists (Requirement 10.6). */
export const MAX_LISTED_VALIDATION_ERRORS = 5;

/** Inline message for a `parsePublicRepoUrl` error code. */
export function repoUrlErrorMessage(code: RepoUrlErrorCode): string {
  return REPO_URL_ERROR_MESSAGES[code];
}

/** `GitHub request failed (HTTP <status>)` (Requirement 9.15). */
export function httpErrorMessage(status: number): string {
  return `GitHub request failed (HTTP ${status})`;
}

/** Fetch progress text (Requirement 9.8). Structurally matches `FetchProgress`. */
export function fetchProgressMessage(progress: {
  phase: "commit" | "kiro-file";
  n: number;
  total: number;
}): string {
  const what = progress.phase === "commit" ? "commit" : ".kiro file";
  return `Fetching ${what} ${progress.n} of ${progress.total}`;
}

/** Exclusion_Summary with the count only (Requirement 11.2, 11.3). */
export function exclusionSummaryMessage(count: number): string {
  return `${count} segments hidden because they could not be safely redacted`;
}

/** Skipped commits and Kiro_Files, count only (Requirement 9.11). */
export function skippedCountMessage(count: number): string {
  return `${count} items skipped`;
}

/** Parse_Issue count only; issue messages are never shown (Requirement 10.9). */
export function parseIssueCountMessage(count: number): string {
  return `${count} parse issues`;
}

/** Status text after the user cancels a load (Requirement 9.9). */
export const LOAD_CANCELLED_MESSAGE = "Load cancelled";

/** Empty Kind_Filter message (Requirement 5.8). */
export function emptyFilterMessage(kindLabel: string): string {
  return `No ${kindLabel} reels in this feed`;
}

/**
 * Lines for one Validation_Error-like entry: `<code> at <path>`, with the
 * empty root pointer shown as `(root)`. The `message` field is never read.
 */
function validationErrorLine(error: { code: string; path: string }): string {
  const path = error.path === "" ? "(root)" : error.path;
  return `${error.code} at ${path}`;
}

/** Alert lines for a LoadError (Requirements 9.3, 9.12–9.15, 10.3, 10.6, 10.8). */
export function formatLoadError(error: LoadError): string[] {
  switch (error.kind) {
    case "invalid-url":
      return [repoUrlErrorMessage(error.code)];
    case "repo-not-found":
      return [REPO_NOT_FOUND_MESSAGE];
    case "rate-limited":
      return [RATE_LIMITED_MESSAGE];
    case "network":
      return [NETWORK_ERROR_MESSAGE];
    case "http":
      return [httpErrorMessage(error.status)];
    case "file-too-large":
      return [FILE_TOO_LARGE_MESSAGE];
    case "file-read-failed":
      return [FILE_READ_FAILED_MESSAGE];
    case "no-commits":
      return [NO_COMMITS_MESSAGE];
    case "invalid-storyboard": {
      const listed = error.errors.slice(0, MAX_LISTED_VALIDATION_ERRORS);
      const lines = listed.map(validationErrorLine);
      const remaining = error.errors.length - listed.length;
      if (remaining > 0) {
        lines.push(`…and ${remaining} more errors`);
      }
      return lines;
    }
  }
}
