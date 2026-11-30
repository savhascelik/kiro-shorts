/**
 * @kiro-shorts/core-parser
 *
 * UI-independent home for diff / `.kiro/` artifact parsing and secret
 * redaction. In the foundation state it exports a single pure helper and the
 * package identifier. This module must stay free of UI frameworks and
 * browser APIs.
 */

/**
 * Clamp a frame index into the valid range for a composition of
 * `totalFrames` frames. Foundation placeholder: a pure, deterministic
 * helper that later reel code can reuse. Ties kiro-shorts' frame-based
 * determinism to a single testable unit.
 *
 * Applying it to an already-valid index is the identity, so the function is
 * idempotent: `clampFrame(clampFrame(f, n), n) === clampFrame(f, n)`.
 * Non-integer inputs are floored, `NaN` frames map to `0`, and a
 * `totalFrames` below 1 (or non-finite) is treated as 1. The result is never
 * `-0`.
 *
 * @param frame - any integer (may be negative or out of range)
 * @param totalFrames - number of frames in the composition (>= 1)
 * @returns an integer in [0, totalFrames - 1]
 */
export function clampFrame(frame: number, totalFrames: number): number {
  const frameCount = Number.isFinite(totalFrames)
    ? Math.max(1, Math.floor(totalFrames))
    : 1;
  const lastFrame = frameCount - 1;

  if (Number.isNaN(frame)) {
    return 0;
  }

  const clamped = Math.min(Math.max(Math.floor(frame), 0), lastFrame);
  // `+ 0` normalises a possible -0 to +0 so Object.is comparisons stay clean.
  return clamped + 0;
}

/** Package identifier, re-exported for the web studio to render. */
export const CORE_PARSER_NAME: "@kiro-shorts/core-parser" =
  "@kiro-shorts/core-parser";

// ---------------------------------------------------------------------------
// Public_API re-exports (Requirement 1.1). Internal helpers stay unexported.
// ---------------------------------------------------------------------------

// Shared result / issue types
export type { ExclusionRecord, ParseIssue, SegmentKind } from "./util/index.js";

// Paths
export { normalizePath } from "./paths/index.js";

// Redaction (Requirements 3–6, 20)
export {
  REDACTION_MASK,
  parseRedactedArtifacts,
  redactCommits,
  redactKiroFiles,
  redactPrompt,
  redactSecrets,
} from "./redact/index.js";
export type {
  RedactCommitsResult,
  RedactKiroResult,
  Redacted,
  RedactionResult,
  RedactOptions,
} from "./redact/index.js";

// Diff parsing, printing, windows, scoring (Requirements 7–12)
export {
  MAX_WINDOW_LINES,
  MIN_WINDOW_LINES,
  buildCodeWindow,
  isNoisyPath,
  parseGitLog,
  parseUnifiedDiff,
  printUnifiedDiff,
  scoreHunks,
} from "./diff/index.js";
export type {
  CodeWindow,
  DiffParseResult,
  FileDiff,
  FileStatus,
  GitLogParseResult,
  Hunk,
  HunkCategory,
  HunkLine,
  LineKind,
  ParsedCommit,
  ScoredHunk,
  ScoreInput,
} from "./diff/index.js";

// Kiro artifacts and front matter (Requirements 13–17)
export {
  parseFrontMatter,
  parseKiroArtifacts,
  printFrontMatter,
} from "./kiro/index.js";
export type {
  AcceptanceCriterion,
  AgentRecord,
  DesignDoc,
  DesignProperty,
  FileMap,
  FrontMatter,
  FrontMatterResult,
  FrontMatterValue,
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
} from "./kiro/index.js";

// GitHub URL parsing and payload mapping (Requirements 18–19)
export {
  commitPath,
  commitsPath,
  contentsPath,
  mapCommitPayload,
  mapContentsPayload,
  mapTreePayload,
  parsePublicRepoUrl,
  treePath,
} from "./github/index.js";
export type {
  CommitMapFailure,
  CommitMapResult,
  ContentsMapResult,
  RepoUrlErrorCode,
  RepoUrlResult,
  TreeMapResult,
} from "./github/index.js";

// Reel_Feed schema, serialization, validation (Requirement 22)
export {
  AUDIO_SRC_PATTERN,
  PERSONAS,
  parseReelFeedJson,
  serializeReelFeed,
  validateReelFeed,
} from "./schema/index.js";
export type {
  CodeStep,
  Composition,
  HookActionType,
  Persona,
  Reel,
  ReelFeedManifest,
  ReelKind,
  ReelMode,
  Scene,
  SceneKind,
  ValidateResult,
  ValidationError,
  ValidationErrorCode,
} from "./schema/index.js";

// Reel_Feed building (Requirement 21)
export { buildChangeSetScenes, buildReelFeed } from "./feed/index.js";
export type { BuildFeedOptions, ChangeSetOptions } from "./feed/index.js";
