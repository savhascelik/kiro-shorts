/**
 * Steering and agent record parsing for `.kiro/steering/<file>.md` and
 * `.kiro/agents/<file>.md` (Requirement 15).
 *
 * Each per-file parser reads the front matter, derives the title and summary
 * from the body (Requirements 15.6–15.8), and returns the record plus any
 * issues. A file with an `invalid-front-matter` issue yields no record, so the
 * caller excludes it and keeps the issue (Requirement 15.9).
 *
 * The caller passes content that is already path-normalized, LF-normalized,
 * and redacted, and sorts records by path. Nothing here throws.
 */

import type { ParseIssue } from "../util/result.js";
import { parseFrontMatter } from "./front-matter.js";
import type { FrontMatter, FrontMatterValue } from "./front-matter.js";
import { extractSummary, firstHeadingTitle } from "./markdown.js";
import type { AgentRecord, InclusionMode, KiroFile, SteeringRecord } from "./types.js";

/** Inclusion modes accepted verbatim from front matter (Requirement 15.2). */
export const KNOWN_INCLUSION_MODES: readonly InclusionMode[] = [
  "always",
  "fileMatch",
  "manual",
  "auto",
];

/** Record (absent when the file is excluded) and issues for one steering file. */
export interface SteeringFileResult {
  record?: SteeringRecord;
  issues: ParseIssue[];
}

/** Record (absent when the file is excluded) and issues for one agent file. */
export interface AgentFileResult {
  record?: AgentRecord;
  issues: ParseIssue[];
}

/** Common front-matter, title, and summary fields of steering and agent records. */
interface MarkdownArtifact {
  frontMatter: FrontMatter;
  title: string;
  summary: string;
}

/** Basename of a Normalized_Path without a trailing `.md`. */
export function basenameWithoutMd(path: string): string {
  const slash = path.lastIndexOf("/");
  const base = slash === -1 ? path : path.slice(slash + 1);
  return base.endsWith(".md") ? base.slice(0, -".md".length) : base;
}

/** Read a front-matter key as an own property (records may have a null prototype). */
function fmValue(fm: FrontMatter, key: string): FrontMatterValue | undefined {
  return Object.prototype.hasOwnProperty.call(fm, key) ? fm[key] : undefined;
}

/**
 * Parse front matter, title, and summary shared by steering and agent files.
 * Returns the artifact (absent on `invalid-front-matter`) and the front-matter
 * issues tagged with the file path.
 */
function parseMarkdownArtifact(file: KiroFile): {
  artifact?: MarkdownArtifact;
  issues: ParseIssue[];
} {
  const parsed = parseFrontMatter(file.content);
  const issues = parsed.issues.map((issue): ParseIssue => ({ ...issue, path: file.path }));
  if (issues.some((issue) => issue.code === "invalid-front-matter")) {
    return { issues };
  }
  const title = firstHeadingTitle(parsed.body) ?? basenameWithoutMd(file.path);
  return {
    artifact: { frontMatter: parsed.frontMatter, title, summary: extractSummary(parsed.body) },
    issues,
  };
}

/** Render a front-matter value for an issue message without dumping long content. */
function describeValue(value: FrontMatterValue): string {
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) return "a list";
  return `"${value.length > 40 ? `${value.slice(0, 40)}...` : value}"`;
}

/**
 * Resolve the inclusion mode (Requirements 15.2–15.4): a known value is used
 * as-is, a missing key means `always`, and anything else (an unknown string,
 * a boolean, or a list) is `unknown` with an `unknown-inclusion` issue.
 */
function resolveInclusion(
  fm: FrontMatter,
  path: string,
): { inclusion: InclusionMode; issue?: ParseIssue } {
  const value = fmValue(fm, "inclusion");
  if (value === undefined) return { inclusion: "always" };
  const known = KNOWN_INCLUSION_MODES.find((mode) => mode === value);
  if (known !== undefined) return { inclusion: known };
  return {
    inclusion: "unknown",
    issue: {
      code: "unknown-inclusion",
      message: `Steering inclusion ${describeValue(value)} is not one of always, fileMatch, manual, or auto.`,
      path,
    },
  };
}

/**
 * The `fileMatchPattern` front-matter value: a string as-is, or a list of
 * patterns joined by `, `. Absent for any other value.
 */
function resolveFileMatchPattern(fm: FrontMatter): string | undefined {
  const value = fmValue(fm, "fileMatchPattern");
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.length > 0) return value.join(", ");
  return undefined;
}

/**
 * Parse one `.kiro/steering/<file>.md` file into a steering record
 * (Requirements 15.1–15.4, 15.6–15.9). Never throws.
 */
export function parseSteeringFile(file: KiroFile): SteeringFileResult {
  const { artifact, issues } = parseMarkdownArtifact(file);
  if (artifact === undefined) return { issues };
  const { inclusion, issue } = resolveInclusion(artifact.frontMatter, file.path);
  if (issue !== undefined) issues.push(issue);
  const record: SteeringRecord = {
    path: file.path,
    frontMatter: artifact.frontMatter,
    title: artifact.title,
    summary: artifact.summary,
    inclusion,
  };
  const fileMatchPattern = resolveFileMatchPattern(artifact.frontMatter);
  if (fileMatchPattern !== undefined) record.fileMatchPattern = fileMatchPattern;
  return { record, issues };
}

/**
 * Parse one `.kiro/agents/<file>.md` file into an agent record
 * (Requirements 15.5–15.9). The name is the front-matter `name` string when
 * present and non-blank, otherwise the Basename without `.md`. Never throws.
 */
export function parseAgentFile(file: KiroFile): AgentFileResult {
  const { artifact, issues } = parseMarkdownArtifact(file);
  if (artifact === undefined) return { issues };
  const fmName = fmValue(artifact.frontMatter, "name");
  const name =
    typeof fmName === "string" && fmName.trim().length > 0
      ? fmName
      : basenameWithoutMd(file.path);
  const record: AgentRecord = {
    path: file.path,
    frontMatter: artifact.frontMatter,
    name,
    title: artifact.title,
    summary: artifact.summary,
  };
  return { record, issues };
}
