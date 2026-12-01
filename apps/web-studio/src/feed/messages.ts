/**
 * Fixed user-facing strings (design: Messages table).
 *
 * The only interpolated values are counts, error codes, JSON Pointer paths,
 * and Kind_Labels. No message includes a `ParseIssue.message`, a
 * `ValidationError.message`, or an `ExclusionRecord.path` or `reason`
 * (Requirement 11.3).
 */
import type { LoadError } from "./types";

export const FILE_TOO_LARGE_MESSAGE = "File is larger than 5 MB";
export const FILE_READ_FAILED_MESSAGE = "The file could not be read.";
export const NO_COMMITS_MESSAGE = "No commits found. Create the file with git log -p.";
export const RENDER_ERROR_MESSAGE = "This reel could not be rendered";
export const PREPARING_CODE_MESSAGE = "Preparing code…";

/** How many Validation_Errors `formatLoadError` lists (Requirement 10.6). */
export const MAX_LISTED_VALIDATION_ERRORS = 5;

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

/** Alert lines for a LoadError (Requirements 10.3, 10.6, 10.8). */
export function formatLoadError(error: LoadError): string[] {
  switch (error.kind) {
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
