// Episode contract shared by the hook recorder, the extension host and the
// webview. Environment-neutral: no Node or DOM imports. Parsers never throw.
export const EPISODE_SCHEMA_VERSION = 1;
/** Session id of the synthetic Stop written by the spike check. */
export const SPIKE_CHECK_SESSION = "kiro-shorts-spike-check";
export type HookScope = "workspace" | "global";
export interface EpisodeEvent {
  v: 1;
  at: number;
  trigger: string;
  scope: HookScope;
  sessionId: string;
  prompt?: string | null;
  promptRedactionFailed?: true;
  toolName?: string;
  filePath?: string;
  tree?: string | null;
  /** Outcome of a test command run by a shell tool call. */
  test?: "pass" | "fail";
}
export interface TestRuns {
  passed: number;
  failed: number;
}
export interface EpisodeChange {
  status: string;
  path: string;
}
export interface Episode {
  v: 1;
  id: string;
  sessionId: string;
  scope: HookScope;
  synthetic: boolean;
  startedAt: number | null;
  stoppedAt: number;
  writtenAt: number;
  prompt: string | null;
  tools: { name: string; count: number }[];
  files: string[];
  treeStart: string | null;
  treeEnd: string | null;
  changes: EpisodeChange[];
  eventCount: number;
  /** Test commands of the turn; absent in v0.1 files. */
  testRuns?: TestRuns;
}
/** The Stop hook call that closes an episode. */
export interface EpisodeStop {
  at: number;
  scope: HookScope;
  sessionId: string;
}
const MAX_SESSION_ID = 80;
/** File-name-safe session id: [^A-Za-z0-9_-] becomes "_", max 80 chars. */
export function safeSessionId(id: string): string {
  const safe = id.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, MAX_SESSION_ID);
  return safe === "" ? "unknown" : safe;
}
type Json = Record<string, unknown>;
function parseObject(text: string): Json | null {
  try {
    const value: unknown = JSON.parse(text);
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}
function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isScope(value: unknown): value is HookScope {
  return value === "workspace" || value === "global";
}
function isTime(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
function isOptional(value: unknown, check: (v: unknown) => boolean): boolean {
  return value === undefined || check(value);
}
const isString = (value: unknown): value is string => typeof value === "string";
const isStringOrNull = (value: unknown): boolean => value === null || typeof value === "string";
/** One JSON line of an open episode file, or null when it is not one. */
export function parseEpisodeEvent(line: string): EpisodeEvent | null {
  const o = parseObject(line);
  if (o === null || o.v !== 1 || !isTime(o.at) || !isString(o.trigger)) return null;
  if (!isScope(o.scope) || !isString(o.sessionId)) return null;
  if (!isOptional(o.prompt, isStringOrNull) || !isOptional(o.promptRedactionFailed, (v) => v === true)) {
    return null;
  }
  if (!isOptional(o.toolName, isString) || !isOptional(o.filePath, isString)) return null;
  if (!isOptional(o.tree, isStringOrNull)) return null;
  if (!isOptional(o.test, (v) => v === "pass" || v === "fail")) return null;
  const event: EpisodeEvent = { v: 1, at: o.at, trigger: o.trigger, scope: o.scope, sessionId: o.sessionId };
  if (o.prompt !== undefined) event.prompt = o.prompt as string | null;
  if (o.promptRedactionFailed === true) event.promptRedactionFailed = true;
  if (o.toolName !== undefined) event.toolName = o.toolName as string;
  if (o.filePath !== undefined) event.filePath = o.filePath as string;
  if (o.tree !== undefined) event.tree = o.tree as string | null;
  if (o.test !== undefined) event.test = o.test as "pass" | "fail";
  return event;
}
const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0;
function testRunsOf(value: unknown): TestRuns | undefined {
  return isObject(value) && isCount(value.passed) && isCount(value.failed)
    ? { passed: value.passed, failed: value.failed }
    : undefined;
}
function isTool(value: unknown): value is { name: string; count: number } {
  return (
    isObject(value) &&
    isString(value.name) &&
    typeof value.count === "number" &&
    Number.isInteger(value.count) &&
    value.count >= 0
  );
}
function isChange(value: unknown): value is EpisodeChange {
  return isObject(value) && isString(value.status) && isString(value.path);
}
function isArrayOf<T>(value: unknown, check: (v: unknown) => v is T): value is T[] {
  return Array.isArray(value) && value.every(check);
}
/** A `.episode.json` file's content, shape-validated, or null. */
export function parseEpisode(text: string): Episode | null {
  return toEpisode(parseObject(text));
}
/** A shape-validated copy of an already parsed value, or null. */
export function toEpisode(o: unknown): Episode | null {
  if (!isObject(o) || o.v !== 1 || !isString(o.id) || !isString(o.sessionId)) return null;
  if (!isScope(o.scope) || typeof o.synthetic !== "boolean") return null;
  if (!(o.startedAt === null || isTime(o.startedAt)) || !isTime(o.stoppedAt) || !isTime(o.writtenAt)) {
    return null;
  }
  if (!isStringOrNull(o.prompt) || !isStringOrNull(o.treeStart) || !isStringOrNull(o.treeEnd)) return null;
  if (!isArrayOf(o.tools, isTool) || !isArrayOf(o.files, isString) || !isArrayOf(o.changes, isChange)) {
    return null;
  }
  if (typeof o.eventCount !== "number" || !Number.isInteger(o.eventCount) || o.eventCount < 0) return null;
  const testRuns = testRunsOf(o.testRuns);
  const episode: Episode = {
    v: 1,
    id: o.id,
    sessionId: o.sessionId,
    scope: o.scope,
    synthetic: o.synthetic,
    startedAt: o.startedAt as number | null,
    stoppedAt: o.stoppedAt,
    writtenAt: o.writtenAt,
    prompt: o.prompt as string | null,
    tools: o.tools.map((tool) => ({ name: tool.name, count: tool.count })),
    files: [...o.files],
    treeStart: o.treeStart as string | null,
    treeEnd: o.treeEnd as string | null,
    changes: o.changes.map((change) => ({ status: change.status, path: change.path })),
    eventCount: o.eventCount,
  };
  if (testRuns !== undefined) episode.testRuns = testRuns;
  return episode;
}
function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
/** Folds a session's events into an episode. Pure. */
export function buildEpisode(
  events: readonly EpisodeEvent[],
  stop: EpisodeStop,
  writtenAt: number,
  changes: readonly EpisodeChange[],
  treeEnd: string | null,
): Episode {
  const start = events.find((event) => event.trigger === "UserPromptSubmit");
  const counts = new Map<string, number>();
  const files = new Set<string>();
  const testRuns: TestRuns = { passed: 0, failed: 0 };
  for (const event of events) {
    if (event.toolName !== undefined) counts.set(event.toolName, (counts.get(event.toolName) ?? 0) + 1);
    if (event.filePath !== undefined) files.add(event.filePath);
    if (event.test === "pass") testRuns.passed++;
    else if (event.test === "fail") testRuns.failed++;
  }
  return {
    v: EPISODE_SCHEMA_VERSION,
    id: `${stop.at}-${safeSessionId(stop.sessionId)}`,
    sessionId: stop.sessionId,
    scope: stop.scope,
    synthetic: stop.sessionId === SPIKE_CHECK_SESSION,
    startedAt: start?.at ?? null,
    stoppedAt: stop.at,
    writtenAt,
    prompt: start?.prompt ?? null,
    tools: [...counts.keys()].sort(byCodeUnit).map((name) => ({ name, count: counts.get(name) ?? 0 })),
    files: [...files].sort(byCodeUnit),
    treeStart: start?.tree ?? null,
    treeEnd,
    changes: changes.map((change) => ({ status: change.status, path: change.path })),
    eventCount: events.length,
    testRuns,
  };
}
