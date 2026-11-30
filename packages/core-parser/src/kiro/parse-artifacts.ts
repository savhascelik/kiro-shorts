/**
 * `parseKiroArtifacts`: File_Map → Kiro_Artifact_Set (Requirements 14–17).
 *
 * Steps:
 *   1. Normalize every path and convert CRLF to LF in every content (17.4).
 *   2. Drop paths that match no spec, steering, agent, or hook pattern,
 *      without a Parse_Issue (17.3).
 *   3. Deduplicate by Normalized_Path with a `duplicate-path` issue (17.2).
 *   4. Group spec files per `<name>` (14.1, 14.5) and parse steering, agent,
 *      and hook files (15, 16). Steering and agent files with an
 *      `invalid-front-matter` issue are excluded (15.9); hook files with an
 *      `invalid-hook-file` issue are excluded (16.3). Each excluded file also
 *      gets a `kiro-file` Exclusion_Record whose reason is that issue code.
 *   5. Sort every list in Code_Unit_Order.
 *
 * Duplicate rule. Requirement 17.2 keeps "the first Kiro_File in input order",
 * but Requirement 17.1 (Property 11) requires the same result for every
 * permutation of the input. When duplicates share the same content the two
 * agree. When their contents differ, no input-position rule can satisfy
 * 17.1, so the entries are first put in a canonical order (Normalized_Path,
 * then LF-normalized content, both in Code_Unit_Order) and the first entry of
 * that order is kept. Every other copy yields one `duplicate-path` issue.
 *
 * Content is expected to be redacted already (`redactKiroFiles`, D7).
 * Nothing here throws.
 */

import { normalizePath } from "../paths/normalize.js";
import type { ExclusionRecord, ParseIssue } from "../util/result.js";
import { compareCodeUnits, sortByCodeUnits } from "../util/sort.js";
import { parseHookFile } from "./hooks.js";
import { parseDesignDoc, parseRequirementsDoc, parseTasksDoc } from "./spec.js";
import { parseAgentFile, parseSteeringFile } from "./steering-agent.js";
import type {
  AgentRecord,
  DesignDoc,
  FileMap,
  HookRecord,
  KiroArtifactSet,
  KiroFile,
  RequirementsDoc,
  SpecRecord,
  SteeringRecord,
  TasksDoc,
} from "./types.js";

/** `.kiro/specs/<name>/{requirements,design,tasks}.md` (Requirement 14.1). */
const SPEC_RE = /^\.kiro\/specs\/([^/]+)\/(requirements|design|tasks)\.md$/;
/** Direct-child `.kiro/steering/<file>.md` (Requirement 15.1). */
const STEERING_RE = /^\.kiro\/steering\/[^/]+\.md$/;
/** Direct-child `.kiro/agents/<file>.md` (Requirement 15.5). */
const AGENT_RE = /^\.kiro\/agents\/[^/]+\.md$/;
/** Direct-child `.kiro/hooks/<file>.json` (Requirement 16.1). */
const HOOK_RE = /^\.kiro\/hooks\/[^/]+\.json$/;

/** Mutable per-name accumulator for one spec directory. */
interface SpecParts {
  requirements?: RequirementsDoc;
  design?: DesignDoc;
  tasks?: TasksDoc;
}

/**
 * Whether Normalized_Path `path` matches any pattern of Requirements 14, 15,
 * or 16. Shared with the GitHub tree mapper (Requirement 19.5).
 */
export function isKiroArtifactPath(path: string): boolean {
  return SPEC_RE.test(path) || STEERING_RE.test(path) || AGENT_RE.test(path) || HOOK_RE.test(path);
}

/**
 * Normalize paths and line endings, keep only artifact paths, and skip
 * entries that are not `{ path: string, content: string }` objects.
 */
function normalizeInput(files: FileMap): KiroFile[] {
  const out: KiroFile[] = [];
  if (!Array.isArray(files)) return out;
  for (const file of files as unknown[]) {
    if (typeof file !== "object" || file === null) continue;
    const { path, content } = file as Partial<KiroFile>;
    if (typeof path !== "string" || typeof content !== "string") continue;
    const normalized = normalizePath(path);
    if (!isKiroArtifactPath(normalized)) continue;
    out.push({ path: normalized, content: content.replace(/\r\n/g, "\n") });
  }
  return out;
}

/**
 * Sort by (path, content) in Code_Unit_Order and keep the first file per
 * path; each dropped copy yields a `duplicate-path` issue (Requirement 17.2).
 */
function dedupe(files: KiroFile[], issues: ParseIssue[]): KiroFile[] {
  const ordered = [...files].sort(
    (a, b) => compareCodeUnits(a.path, b.path) || compareCodeUnits(a.content, b.content),
  );
  const kept: KiroFile[] = [];
  for (const file of ordered) {
    const last = kept[kept.length - 1];
    if (last !== undefined && last.path === file.path) {
      issues.push({
        code: "duplicate-path",
        message: "Duplicate Kiro_File path; one copy kept and this copy ignored.",
        path: file.path,
      });
      continue;
    }
    kept.push(file);
  }
  return kept;
}

/** Parse one spec file into its part of the per-name accumulator. */
function addSpecPart(specs: Map<string, SpecParts>, name: string, kind: string, text: string): void {
  let parts = specs.get(name);
  if (parts === undefined) {
    parts = {};
    specs.set(name, parts);
  }
  if (kind === "requirements") parts.requirements = parseRequirementsDoc(text);
  else if (kind === "design") parts.design = parseDesignDoc(text);
  else parts.tasks = parseTasksDoc(text);
}

/** Build SpecRecords sorted by name, with absent parts omitted (14.1, 14.5). */
function buildSpecs(specs: Map<string, SpecParts>): SpecRecord[] {
  const names = sortByCodeUnits([...specs.keys()]);
  return names.map((name): SpecRecord => {
    const parts = specs.get(name) ?? {};
    const record: SpecRecord = { name };
    if (parts.requirements !== undefined) record.requirements = parts.requirements;
    if (parts.design !== undefined) record.design = parts.design;
    if (parts.tasks !== undefined) record.tasks = parts.tasks;
    return record;
  });
}

/** Deterministic issue order: path, line, code, then message. */
function compareIssues(a: ParseIssue, b: ParseIssue): number {
  return (
    compareCodeUnits(a.path ?? "", b.path ?? "") ||
    (a.line ?? 0) - (b.line ?? 0) ||
    compareCodeUnits(a.code, b.code) ||
    compareCodeUnits(a.message, b.message)
  );
}

function exclusion(path: string, reason: string): ExclusionRecord {
  return { segmentKind: "kiro-file", path, reason };
}

/**
 * Parse an in-memory File_Map into a Kiro_Artifact_Set
 * (Requirements 14.1, 14.5, 15, 16, 17). The result is independent of the
 * input order of the File_Map (Requirement 17.1). Never throws.
 */
export function parseKiroArtifacts(files: FileMap): KiroArtifactSet {
  const issues: ParseIssue[] = [];
  const exclusions: ExclusionRecord[] = [];
  const specParts = new Map<string, SpecParts>();
  const steering: SteeringRecord[] = [];
  const agents: AgentRecord[] = [];
  const hooks: HookRecord[] = [];

  for (const file of dedupe(normalizeInput(files), issues)) {
    const spec = SPEC_RE.exec(file.path);
    if (spec !== null) {
      addSpecPart(specParts, spec[1] ?? "", spec[2] ?? "", file.content);
    } else if (STEERING_RE.test(file.path)) {
      const result = parseSteeringFile(file);
      issues.push(...result.issues);
      if (result.record === undefined) exclusions.push(exclusion(file.path, "invalid-front-matter"));
      else steering.push(result.record);
    } else if (AGENT_RE.test(file.path)) {
      const result = parseAgentFile(file);
      issues.push(...result.issues);
      if (result.record === undefined) exclusions.push(exclusion(file.path, "invalid-front-matter"));
      else agents.push(result.record);
    } else {
      const result = parseHookFile(file);
      issues.push(...result.issues);
      hooks.push(...result.hooks);
      if (result.issues.some((issue) => issue.code === "invalid-hook-file")) {
        exclusions.push(exclusion(file.path, "invalid-hook-file"));
      }
    }
  }

  return {
    specs: buildSpecs(specParts),
    steering: sortByCodeUnits(steering, (record) => record.path),
    agents: sortByCodeUnits(agents, (record) => record.path),
    hooks: [...hooks].sort(
      (a, b) => compareCodeUnits(a.path, b.path) || a.entryIndex - b.entryIndex,
    ),
    issues: [...issues].sort(compareIssues),
    exclusions: [...exclusions].sort(
      (a, b) => compareCodeUnits(a.path, b.path) || compareCodeUnits(a.reason, b.reason),
    ),
  };
}
