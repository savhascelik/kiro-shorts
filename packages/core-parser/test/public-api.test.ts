import { describe, it, expect, expectTypeOf } from "vitest";
import * as api from "../src/index";
import {
  clampFrame,
  CORE_PARSER_NAME,
  MAX_WINDOW_LINES,
  MIN_WINDOW_LINES,
  REDACTION_MASK,
} from "../src/index";
import type {
  AcceptanceCriterion,
  AgentRecord,
  BuildFeedOptions,
  CodeStep,
  CodeWindow,
  CommitMapFailure,
  CommitMapResult,
  Composition,
  ContentsMapResult,
  DesignDoc,
  DesignProperty,
  DiffParseResult,
  ExclusionRecord,
  FileDiff,
  FileMap,
  FileStatus,
  FrontMatter,
  FrontMatterResult,
  FrontMatterValue,
  GitLogParseResult,
  HookActionType,
  HookRecord,
  HookTrigger,
  Hunk,
  HunkCategory,
  HunkLine,
  InclusionMode,
  KiroArtifactSet,
  KiroFile,
  LineKind,
  ParsedCommit,
  ParseIssue,
  RedactCommitsResult,
  Redacted,
  RedactionResult,
  RedactKiroResult,
  RedactOptions,
  Reel,
  ReelFeedManifest,
  ReelKind,
  ReelMode,
  RepoUrlErrorCode,
  RepoUrlResult,
  Requirement,
  RequirementsDoc,
  Scene,
  SceneKind,
  ScoredHunk,
  ScoreInput,
  SegmentKind,
  SpecRecord,
  SteeringRecord,
  TaskItem,
  TasksDoc,
  TreeMapResult,
  ValidateResult,
  ValidationError,
  ValidationErrorCode,
} from "../src/index";

// Unit tests for the package's public export surface.
// Validates: Requirements 1.1, 1.2

const REQUIRED_FUNCTIONS = [
  "redactSecrets",
  "redactCommits",
  "redactKiroFiles",
  "parseRedactedArtifacts",
  "parseUnifiedDiff",
  "parseGitLog",
  "printUnifiedDiff",
  "isNoisyPath",
  "normalizePath",
  "buildCodeWindow",
  "scoreHunks",
  "parseKiroArtifacts",
  "parseFrontMatter",
  "printFrontMatter",
  "parsePublicRepoUrl",
  "commitsPath",
  "commitPath",
  "treePath",
  "contentsPath",
  "mapCommitPayload",
  "mapTreePayload",
  "mapContentsPayload",
  "buildReelFeed",
  "buildChangeSetScenes",
  "serializeReelFeed",
  "validateReelFeed",
  "parseReelFeedJson",
  "clampFrame",
] as const satisfies readonly (keyof typeof api)[];

// Type-level check: every required public type is importable from the entry
// point. If any name stops being exported, the test-tree typecheck fails.
type RequiredPublicTypes = [
  AcceptanceCriterion,
  AgentRecord,
  BuildFeedOptions,
  CodeStep,
  CodeWindow,
  CommitMapFailure,
  CommitMapResult,
  Composition,
  ContentsMapResult,
  DesignDoc,
  DesignProperty,
  DiffParseResult,
  ExclusionRecord,
  FileDiff,
  FileMap,
  FileStatus,
  FrontMatter,
  FrontMatterResult,
  FrontMatterValue,
  GitLogParseResult,
  HookActionType,
  HookRecord,
  HookTrigger,
  Hunk,
  HunkCategory,
  HunkLine,
  InclusionMode,
  KiroArtifactSet,
  KiroFile,
  LineKind,
  ParsedCommit,
  ParseIssue,
  RedactCommitsResult,
  Redacted<string>,
  RedactionResult,
  RedactKiroResult,
  RedactOptions,
  Reel,
  ReelFeedManifest,
  ReelKind,
  ReelMode,
  RepoUrlErrorCode,
  RepoUrlResult,
  Requirement,
  RequirementsDoc,
  Scene,
  SceneKind,
  ScoredHunk,
  ScoreInput,
  SegmentKind,
  SpecRecord,
  SteeringRecord,
  TaskItem,
  TasksDoc,
  TreeMapResult,
  ValidateResult,
  ValidationError,
  ValidationErrorCode,
];

describe("public API surface", () => {
  it.each(REQUIRED_FUNCTIONS)("exports %s as a function", (name) => {
    expect(typeof api[name]).toBe("function");
  });

  it("exports the documented constants with their exact values", () => {
    expect(REDACTION_MASK).toBe("[REDACTED]");
    expect(MIN_WINDOW_LINES).toBe(12);
    expect(MAX_WINDOW_LINES).toBe(28);
    expect(CORE_PARSER_NAME).toBe("@kiro-shorts/core-parser");
  });

  it("exports the required public types", () => {
    expectTypeOf<RequiredPublicTypes>().not.toBeNever();
    expectTypeOf(CORE_PARSER_NAME).toEqualTypeOf<"@kiro-shorts/core-parser">();
    expectTypeOf(clampFrame).toEqualTypeOf<
      (frame: number, totalFrames: number) => number
    >();
  });
});

describe("foundation exports keep their behavior", () => {
  it("clampFrame clamps into [0, totalFrames - 1]", () => {
    expect(clampFrame(-1, 10)).toBe(0);
    expect(clampFrame(4, 10)).toBe(4);
    expect(clampFrame(10, 10)).toBe(9);
    expect(clampFrame(25, 10)).toBe(9);
    expect(clampFrame(5, 1)).toBe(0);
  });

  it("clampFrame floors non-integers, maps NaN to 0, and treats bad totals as 1", () => {
    expect(clampFrame(3.7, 10)).toBe(3);
    expect(clampFrame(Number.NaN, 10)).toBe(0);
    expect(clampFrame(5, 0)).toBe(0);
    expect(clampFrame(5, Number.POSITIVE_INFINITY)).toBe(0);
    expect(Object.is(clampFrame(-0, 10), 0)).toBe(true);
  });

  it("clampFrame is idempotent on a sample of inputs", () => {
    for (const [f, n] of [
      [-3, 5],
      [2, 5],
      [9, 5],
      [1.5, 2.5],
    ] as const) {
      const once = clampFrame(f, n);
      expect(clampFrame(once, n)).toBe(once);
    }
  });
});
