/**
 * Shared types for Kiro artifact parsing (Requirements 14–17).
 *
 * Every `kiro/` module imports its record shapes from here so the
 * per-file parsers and `parseKiroArtifacts` agree on one definition.
 */

import type { ExclusionRecord, ParseIssue } from "../util/result.js";
import type { FrontMatter } from "./front-matter.js";

/** One in-memory `.kiro/` file: a path and its text content. */
export interface KiroFile {
  path: string;
  content: string;
}

/** An in-memory list of Kiro_Files (local repo or fetched GitHub tree). */
export type FileMap = KiroFile[];

/** One numbered acceptance criterion, with ID `<N>.<index>`. */
export interface AcceptanceCriterion {
  id: string;
  text: string;
}

/** One `### Requirement <N>` block of a requirements file (Requirement 14.2). */
export interface Requirement {
  id: string;
  title: string;
  userStory: string;
  criteria: AcceptanceCriterion[];
}

/** One `### Property <N>: <title>` block of a design file (Requirement 14.3). */
export interface DesignProperty {
  id: string;
  title: string;
  statement: string;
  validates: string[];
}

/** One checkbox item of a tasks file (Requirement 14.4). */
export interface TaskItem {
  id: string;
  title: string;
  completed: boolean;
  optional: boolean;
  level: 0 | 1;
  requirements: string[];
}

/** Parsed requirements file. */
export interface RequirementsDoc {
  title: string;
  items: Requirement[];
}

/** Parsed design file. */
export interface DesignDoc {
  title: string;
  sections: string[];
  properties: DesignProperty[];
}

/** Parsed tasks file. */
export interface TasksDoc {
  title: string;
  items: TaskItem[];
}

/** One `.kiro/specs/<name>/` directory; absent parts are omitted (Requirement 14.5). */
export interface SpecRecord {
  name: string;
  requirements?: RequirementsDoc;
  design?: DesignDoc;
  tasks?: TasksDoc;
}

/** Steering inclusion mode (Requirement 15.2–15.4). */
export type InclusionMode = "always" | "fileMatch" | "manual" | "auto" | "unknown";

/** One `.kiro/steering/<file>.md` record (Requirement 15.1). */
export interface SteeringRecord {
  path: string;
  frontMatter: FrontMatter;
  title: string;
  summary: string;
  inclusion: InclusionMode;
  fileMatchPattern?: string;
}

/** One `.kiro/agents/<file>.md` record (Requirement 15.5). */
export interface AgentRecord {
  path: string;
  frontMatter: FrontMatter;
  name: string;
  title: string;
  summary: string;
}

/** A hook trigger: one of the 14 known triggers or an arbitrary string. */
export type HookTrigger = string;

/** One hook entry of a `.kiro/hooks/<file>.json` file (Requirement 16.2). */
export interface HookRecord {
  path: string;
  entryIndex: number;
  name: string;
  trigger: HookTrigger;
  matcher?: string;
  actionType: "command" | "agent";
  command?: string;
  prompt?: string;
  knownTrigger: boolean;
}

/** The full result of `parseKiroArtifacts` (Requirements 14–17). */
export interface KiroArtifactSet {
  specs: SpecRecord[];
  steering: SteeringRecord[];
  agents: AgentRecord[];
  hooks: HookRecord[];
  issues: ParseIssue[];
  exclusions: ExclusionRecord[];
}
