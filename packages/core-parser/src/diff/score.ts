/**
 * Hunk scoring and ranking (Requirement 12).
 *
 * Each windowed Hunk gets a Hunk_Category from the first matching rule
 * (style, test, bugfix, refactor, logic, docs/config, other) and a score of
 * `weight + min(changedLineCount, 9)`. Hunks are then ranked by score
 * descending, commit index ascending, `fileDiff.newPath` in Code_Unit_Order,
 * and hunk index ascending.
 *
 * Decisions:
 * - A Hunk with zero Changed_Lines is `style`: Requirement 12.1 quantifies
 *   over every Changed_Line, which holds vacuously for none. Such a Hunk
 *   shows no change, so its score of 0 correctly ranks it last.
 * - Path rules read `fileDiff.newPath` (the parser stores the surviving path
 *   there for deletions too), normalized first. Extension checks are
 *   case-sensitive, matching git path semantics.
 * - "Whole word" means bounded by characters outside `[A-Za-z0-9_]` (or the
 *   string edges). Commit-message words match case-insensitively; logic
 *   tokens match case-sensitively. `=>` is a plain substring.
 * - When all four ranking keys tie (duplicate inputs), the input index breaks
 *   the tie. Ranking an already ranked list therefore keeps its order, so the
 *   comparator is a total order and ranking is idempotent (Requirement 12.10).
 */

import { basename, normalizePath } from "../paths/normalize.js";
import { compareCodeUnits } from "../util/sort.js";
import type { FileDiff, Hunk } from "./types.js";

/** Category assigned to a scored Hunk (Hunk_Category). */
export type HunkCategory =
  | "bugfix"
  | "logic"
  | "refactor"
  | "test"
  | "other"
  | "config"
  | "docs"
  | "style";

/** One Hunk to score, with the commit and file context it came from. */
export interface ScoreInput {
  commitIndex: number;
  commitMessageFirstLine: string;
  fileDiff: FileDiff;
  hunkIndex: number;
  hunk: Hunk;
}

/** A Hunk with its category and integer score. */
export interface ScoredHunk {
  commitIndex: number;
  fileDiff: FileDiff;
  hunkIndex: number;
  hunk: Hunk;
  category: HunkCategory;
  score: number;
}

/** Category weights (Requirement 12.8). */
const WEIGHTS: Readonly<Record<HunkCategory, number>> = {
  bugfix: 90,
  logic: 80,
  refactor: 70,
  test: 50,
  other: 40,
  config: 30,
  docs: 20,
  style: 0,
};

/** Cap on the Changed_Line count added to the weight (Requirement 12.8). */
const MAX_CHANGED_BONUS = 9;

/** Code_File Basename suffixes. */
const CODE_EXTENSIONS: readonly string[] = [
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".go", ".rs", ".java",
  ".kt", ".cs", ".rb", ".php", ".swift", ".c", ".cc", ".cpp", ".h", ".hpp",
];

/** Basename suffixes for `docs` and `config` (Requirement 12.6). */
const DOCS_EXTENSIONS: readonly string[] = [".md", ".mdx", ".txt", ".rst"];
const CONFIG_EXTENSIONS: readonly string[] = [".json", ".yaml", ".yml", ".toml", ".ini"];

/** Directory or file segments that mark a test path (Requirement 12.2). */
const TEST_SEGMENTS: ReadonlySet<string> = new Set(["test", "tests", "__tests__"]);

/**
 * Builds a whole-word matcher: the word must not be preceded or followed by a
 * character in `[A-Za-z0-9_]`.
 */
function wholeWords(words: readonly string[], flags: string): RegExp {
  return new RegExp(`(?<![A-Za-z0-9_])(?:${words.join("|")})(?![A-Za-z0-9_])`, flags);
}

const BUGFIX_WORDS = wholeWords(["fix", "fixes", "fixed", "bug", "bugfix", "hotfix"], "i");
const REFACTOR_WORDS = wholeWords(["refactor", "rename", "extract", "cleanup"], "i");
const LOGIC_TOKENS = wholeWords(
  [
    "if", "else", "for", "while", "switch", "case", "return", "function",
    "class", "throw", "try", "catch", "async", "await", "def", "fn",
  ],
  "",
);
const ARROW = "=>";

/** Matches every whitespace character, for the `style` comparison. */
const WHITESPACE = /\s/g;

function endsWithAny(name: string, suffixes: readonly string[]): boolean {
  return suffixes.some((suffix) => name.endsWith(suffix));
}

function isTestPath(normalized: string): boolean {
  if (normalized.split("/").some((segment) => TEST_SEGMENTS.has(segment))) return true;
  const name = basename(normalized);
  return name.includes(".test.") || name.includes(".spec.");
}

/**
 * Returns true when adds and deletes, with all whitespace removed, form equal
 * multisets: every Changed_Line then pairs one-to-one with an opposite-kind
 * Changed_Line of equal stripped text (Requirement 12.1).
 */
function isStyleOnly(hunk: Hunk): boolean {
  const balance = new Map<string, number>();
  for (const line of hunk.lines) {
    if (line.kind === "context") continue;
    const key = line.text.replace(WHITESPACE, "");
    const delta = line.kind === "add" ? 1 : -1;
    balance.set(key, (balance.get(key) ?? 0) + delta);
  }
  for (const count of balance.values()) {
    if (count !== 0) return false;
  }
  return true;
}

function hasLogicToken(hunk: Hunk): boolean {
  return hunk.lines.some(
    (line) =>
      line.kind !== "context" && (line.text.includes(ARROW) || LOGIC_TOKENS.test(line.text)),
  );
}

/** Applies the category rules in priority order (Requirement 12.1–12.7). */
function categorize(input: ScoreInput): HunkCategory {
  const { hunk, commitMessageFirstLine } = input;
  if (isStyleOnly(hunk)) return "style";
  const normalized = normalizePath(input.fileDiff.newPath);
  if (isTestPath(normalized)) return "test";
  const name = basename(normalized);
  if (endsWithAny(name, CODE_EXTENSIONS)) {
    if (BUGFIX_WORDS.test(commitMessageFirstLine)) return "bugfix";
    if (REFACTOR_WORDS.test(commitMessageFirstLine)) return "refactor";
    if (hasLogicToken(hunk)) return "logic";
    return "other";
  }
  if (endsWithAny(name, DOCS_EXTENSIONS)) return "docs";
  if (endsWithAny(name, CONFIG_EXTENSIONS)) return "config";
  return "other";
}

function countChangedLines(hunk: Hunk): number {
  let count = 0;
  for (const line of hunk.lines) {
    if (line.kind !== "context") count++;
  }
  return count;
}

/** Ranking comparator (Requirement 12.9), with input index as final tie-break. */
function compareRanked(
  left: { scored: ScoredHunk; index: number },
  right: { scored: ScoredHunk; index: number },
): number {
  const a = left.scored;
  const b = right.scored;
  if (a.score !== b.score) return b.score - a.score;
  if (a.commitIndex !== b.commitIndex) return a.commitIndex - b.commitIndex;
  const byPath = compareCodeUnits(a.fileDiff.newPath, b.fileDiff.newPath);
  if (byPath !== 0) return byPath;
  if (a.hunkIndex !== b.hunkIndex) return a.hunkIndex - b.hunkIndex;
  return left.index - right.index;
}

/**
 * Scores every input Hunk and returns them ranked (Requirement 12). The
 * output is a permutation of the inputs; the input array is not mutated.
 */
export function scoreHunks(inputs: ScoreInput[]): ScoredHunk[] {
  const decorated = inputs.map((input, index) => {
    const category = categorize(input);
    const changed = countChangedLines(input.hunk);
    const scored: ScoredHunk = {
      commitIndex: input.commitIndex,
      fileDiff: input.fileDiff,
      hunkIndex: input.hunkIndex,
      hunk: input.hunk,
      category,
      score: WEIGHTS[category] + Math.min(changed, MAX_CHANGED_BONUS),
    };
    return { scored, index };
  });
  decorated.sort(compareRanked);
  return decorated.map((entry) => entry.scored);
}
