// Story card contract between the extension host and the webview.
// Environment-neutral: no Node or DOM imports. Guards never throw.
export type StoryKind = "workflow-run" | "session";
/** Line counts of a story diff (`git diff --numstat`). */
export interface DiffStats {
  files: number;
  added: number;
  removed: number;
}
export type StoryFileStatus = "A" | "M" | "D" | "R";
/** One changed file of a story. */
export interface StoryFile {
  status: StoryFileStatus;
  /** Redacted, workspace-relative, forward slashes. */
  path: string;
  /** First changed line (1-based) in the new file; null for deletions or no hunk. */
  line: number | null;
  added: number;
  removed: number;
}
export type ShortState = "none" | "writing" | "ready";
export type NarratorSource = "ai" | "template";
export interface StoryCard {
  id: string;
  kind: StoryKind;
  title: string;
  startedAt: number;
  endedAt: number;
  /** Members with role root or turn. */
  turns: number;
  /** Members with role step. */
  steps: number;
  complete: boolean;
  /** At most MAX_CARD_FILES. */
  files: StoryFile[];
  totals: DiffStats | null;
  testRuns: { passed: number; failed: number };
  short: ShortState;
  narrator: NarratorSource | null;
  notice: string | null;
}
/** Most files listed on a story card. */
export const MAX_CARD_FILES = 8;
type Json = Record<string, unknown>;
function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function hasKeys(o: Json, keys: readonly string[]): boolean {
  const own = Object.keys(o);
  return own.length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(o, key));
}
const isString = (value: unknown): value is string => typeof value === "string";
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;
const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const FILE_KEYS = ["status", "path", "line", "added", "removed"];
const STATS_KEYS = ["files", "added", "removed"];
const CARD_KEYS = [
  "id",
  "kind",
  "title",
  "startedAt",
  "endedAt",
  "turns",
  "steps",
  "complete",
  "files",
  "totals",
  "testRuns",
  "short",
  "narrator",
  "notice",
];
/** True when `value` is exactly a `StoryFile`. */
export function isStoryFile(value: unknown): value is StoryFile {
  if (!isObject(value) || !hasKeys(value, FILE_KEYS)) return false;
  if (!["A", "M", "D", "R"].includes(value.status as string) || !isString(value.path)) return false;
  const line = value.line;
  if (line !== null && !(typeof line === "number" && Number.isInteger(line) && line >= 1)) return false;
  return isCount(value.added) && isCount(value.removed);
}
function isStats(value: unknown): value is DiffStats {
  return isObject(value) && hasKeys(value, STATS_KEYS) && isCount(value.files) && isCount(value.added) && isCount(value.removed);
}
function isTestRuns(value: unknown): boolean {
  return isObject(value) && hasKeys(value, ["passed", "failed"]) && isCount(value.passed) && isCount(value.failed);
}
/** True when `value` is exactly a `StoryCard`. */
export function isStoryCard(value: unknown): value is StoryCard {
  if (!isObject(value) || !hasKeys(value, CARD_KEYS)) return false;
  if (!isString(value.id) || !isString(value.title)) return false;
  if (value.kind !== "workflow-run" && value.kind !== "session") return false;
  if (!isTime(value.startedAt) || !isTime(value.endedAt)) return false;
  if (!isCount(value.turns) || !isCount(value.steps) || typeof value.complete !== "boolean") return false;
  if (!Array.isArray(value.files) || value.files.length > MAX_CARD_FILES || !value.files.every(isStoryFile)) return false;
  if (value.totals !== null && !isStats(value.totals)) return false;
  if (!isTestRuns(value.testRuns)) return false;
  if (value.short !== "none" && value.short !== "writing" && value.short !== "ready") return false;
  if (value.narrator !== null && value.narrator !== "ai" && value.narrator !== "template") return false;
  return value.notice === null || isString(value.notice);
}
