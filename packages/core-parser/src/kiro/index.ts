/**
 * Public surface of the Kiro artifact parser (Requirements 13–17).
 * Internal helpers (per-file parsers, Markdown scanning) are not re-exported.
 */

export { parseKiroArtifacts } from "./parse-artifacts.js";
export { parseFrontMatter, printFrontMatter } from "./front-matter.js";
export type { FrontMatter, FrontMatterResult, FrontMatterValue } from "./front-matter.js";
export type {
  AcceptanceCriterion,
  AgentRecord,
  DesignDoc,
  DesignProperty,
  FileMap,
  HookRecord,
  HookTrigger,
  InclusionMode,
  KiroArtifactSet,
  KiroFile,
  Requirement,
  RequirementsDoc,
  SpecRecord,
  SteeringRecord,
  TaskItem,
  TasksDoc,
} from "./types.js";
