/**
 * Redaction_Pipeline and `Redacted<T>` brands (Requirement 20, decision D7).
 *
 * This module is the only place a `Redacted<T>` value is minted, so the
 * Reel_Feed_Builder, which accepts only branded inputs, cannot be handed
 * unredacted data (Requirement 20.8).
 *
 * - `redactKiroFiles` redacts each Kiro_File's full content with its path,
 *   before parsing (Requirement 20.1, D7). A failing file is dropped whole and
 *   recorded as a `kiro-file` Exclusion_Record (Requirement 20.5).
 * - `redactCommits` drops Noisy_Files (`isNoisyFileDiff`, either path noisy)
 *   without a record, then redacts each commit message (no path) and each
 *   File_Diff's hunks with the File_Diff `newPath`, or `oldPath` for deleted
 *   files, normalized (Requirement 20.2). Hunk mechanics, including PEM
 *   collapse and the `pem-block-spans-line-kinds` exclusion, live in
 *   `pipeline-hunk.ts` (Requirements 20.3, 20.4).
 * - Fail-closed (Requirement 20.5): any failure inside a File_Diff (a heading
 *   or a side of any hunk) drops that whole File_Diff; the first failure in
 *   hunk order (heading, Old_Side, New_Side) supplies the reason, and each
 *   excluded segment yields exactly one record. A failing commit message
 *   becomes `""` and the commit keeps its successfully redacted File_Diffs
 *   (Requirement 20.6). Author fields, SHAs, paths, and flags are copied
 *   unchanged; Requirement 20.2 does not list them for redaction.
 * - Exclusion_Records are sorted by commit input index, then `path` in
 *   Code_Unit_Order (Requirement 20.7), stable for ties. `path` is the
 *   Normalized_Path of a File_Diff or Kiro_File, or the commit SHA for a
 *   commit message. `redactKiroFiles` records have no commit index and are
 *   sorted by path alone.
 * - `parseRedactedArtifacts` parses already redacted Kiro_Files with
 *   `parseKiroArtifacts` and brands the result. Exclusions returned by
 *   `redactKiroFiles` are not merged into it; callers keep both.
 *
 * Inputs are never mutated; every output object is freshly built. Never
 * throws (Requirement 1.7).
 */
import { redactSecrets } from "./redact-secrets.js";
import { redactHunk } from "./pipeline-hunk.js";
import { isNoisyFileDiff } from "../diff/noise.js";
import { parseKiroArtifacts } from "../kiro/parse-artifacts.js";
import { normalizePath } from "../paths/normalize.js";
import { compareCodeUnits } from "../util/sort.js";
import type { FileDiff, Hunk, ParsedCommit } from "../diff/types.js";
import type { FileMap, KiroArtifactSet, KiroFile } from "../kiro/types.js";
import type { ExclusionRecord } from "../util/result.js";

declare const redactedBrand: unique symbol;

/** A value produced by the Redaction_Pipeline; only this module mints it. */
export type Redacted<T> = T & { readonly [redactedBrand]: "redacted" };

/** Result of `redactCommits`. */
export interface RedactCommitsResult {
  commits: Redacted<ParsedCommit>[];
  exclusions: ExclusionRecord[];
}

/** Result of `redactKiroFiles`. */
export interface RedactKiroResult {
  files: Redacted<KiroFile>[];
  exclusions: ExclusionRecord[];
}

/** Brands a value that has passed through the Redaction_Pipeline. */
function mint<T>(value: T): Redacted<T> {
  return value as Redacted<T>;
}

/** An Exclusion_Record with its sort keys. */
interface KeyedExclusion {
  commitIndex: number;
  order: number;
  record: ExclusionRecord;
}

/** Sorts by commit index, then path (Code_Unit_Order), then insertion order. */
function sortExclusions(keyed: KeyedExclusion[]): ExclusionRecord[] {
  return [...keyed]
    .sort(
      (a, b) =>
        a.commitIndex - b.commitIndex ||
        compareCodeUnits(a.record.path, b.record.path) ||
        a.order - b.order,
    )
    .map((k) => k.record);
}

type FileDiffRedaction =
  | { ok: true; file: FileDiff }
  | { ok: false; reason: string };

/** The path a File_Diff is redacted and recorded under (Requirement 20.2). */
function fileDiffPath(file: FileDiff): string {
  return normalizePath(file.status === "deleted" ? file.oldPath : file.newPath);
}

/** Redacts every hunk of a File_Diff; the first failure fails the File_Diff. */
function redactFileDiff(file: FileDiff, path: string): FileDiffRedaction {
  const hunks: Hunk[] = [];
  for (const hunk of file.hunks) {
    const r = redactHunk(hunk, path);
    if (!r.ok) return { ok: false, reason: r.reason };
    hunks.push(r.hunk);
  }
  return {
    ok: true,
    file: {
      oldPath: file.oldPath,
      newPath: file.newPath,
      status: file.status,
      isBinary: file.isBinary,
      patchUnavailable: file.patchUnavailable,
      hunks,
    },
  };
}

/**
 * Redacts Parsed_Commits: drops Noisy_Files, then redacts messages, hunk
 * headings, and hunk sides, failing closed per Content_Segment
 * (Requirements 20.2–20.7).
 */
export function redactCommits(commits: ParsedCommit[]): RedactCommitsResult {
  const keyed: KeyedExclusion[] = [];
  const exclude = (commitIndex: number, record: ExclusionRecord): void => {
    keyed.push({ commitIndex, order: keyed.length, record });
  };
  const out = commits.map((commit, commitIndex) => {
    const msg = redactSecrets(commit.message);
    if (!msg.ok) {
      exclude(commitIndex, {
        segmentKind: "commit-message",
        path: commit.sha,
        reason: msg.reason,
      });
    }
    const files: FileDiff[] = [];
    for (const file of commit.files) {
      if (isNoisyFileDiff(file)) continue;
      const path = fileDiffPath(file);
      const r = redactFileDiff(file, path);
      if (r.ok) files.push(r.file);
      else exclude(commitIndex, { segmentKind: "file-diff", path, reason: r.reason });
    }
    return mint<ParsedCommit>({
      sha: commit.sha,
      parentShas: [...commit.parentShas],
      authorName: commit.authorName,
      authorEmail: commit.authorEmail,
      authorDate: commit.authorDate,
      message: msg.ok ? msg.text : "",
      files,
    });
  });
  return { commits: out, exclusions: sortExclusions(keyed) };
}

/**
 * Redacts each Kiro_File's full content with its path, before parsing
 * (Requirement 20.1). A failing file is excluded whole (Requirement 20.5).
 */
export function redactKiroFiles(files: FileMap): RedactKiroResult {
  const keyed: KeyedExclusion[] = [];
  const out: Redacted<KiroFile>[] = [];
  for (const file of files) {
    const r = redactSecrets(file.content, { path: file.path });
    if (r.ok) {
      out.push(mint<KiroFile>({ path: file.path, content: r.text }));
    } else {
      keyed.push({
        commitIndex: 0,
        order: keyed.length,
        record: {
          segmentKind: "kiro-file",
          path: normalizePath(file.path),
          reason: r.reason,
        },
      });
    }
  }
  return { files: out, exclusions: sortExclusions(keyed) };
}

/** Parses redacted Kiro_Files and brands the Kiro_Artifact_Set (Requirement 20.8). */
export function parseRedactedArtifacts(
  files: Redacted<KiroFile>[],
): Redacted<KiroArtifactSet> {
  return mint(parseKiroArtifacts(files));
}
