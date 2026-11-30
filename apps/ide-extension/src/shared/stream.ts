// Central cross-window event stream, schema v1: one JSON line per hook call of
// the global recorder in ~/.kiro/kiro-shorts/stream/<safeSessionId>.jsonl.
// Environment-neutral: no Node or DOM imports. Parsers never throw.
import type { EpisodeEvent } from "./episode";
export const STREAM_SCHEMA_VERSION = 1;
/** Longest redacted prompt kept in a stream line, in UTF-16 code units. */
export const STREAM_PROMPT_MAX = 2000;
export interface StreamEvent {
  v: 1;
  at: number;
  trigger: string;
  sessionId: string;
  /** Workspace root the hook ran in. */
  cwd: string;
  prompt?: string | null;
  promptRedactionFailed?: true;
  toolName?: string;
  filePath?: string;
  /** Set on Stop when the global recorder wrote an episode. */
  episodeId?: string;
}
type Json = Record<string, unknown>;
function parseObject(text: string): Json | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Json) : null;
  } catch {
    return null;
  }
}
const isString = (value: unknown): value is string => typeof value === "string";
const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
function isOptional(value: unknown, check: (v: unknown) => boolean): boolean {
  return value === undefined || check(value);
}
/** One JSON line of a stream file, or null when it is not one. */
export function parseStreamEvent(line: string): StreamEvent | null {
  const o = parseObject(line);
  if (o === null || o.v !== 1 || !isTime(o.at) || !isString(o.trigger)) return null;
  if (!isString(o.sessionId) || !isString(o.cwd)) return null;
  if (!isOptional(o.prompt, (v) => v === null || isString(v))) return null;
  if (!isOptional(o.promptRedactionFailed, (v) => v === true)) return null;
  if (!isOptional(o.toolName, isString) || !isOptional(o.filePath, isString)) return null;
  if (!isOptional(o.episodeId, isString)) return null;
  const event: StreamEvent = { v: 1, at: o.at, trigger: o.trigger, sessionId: o.sessionId, cwd: o.cwd };
  if (o.prompt !== undefined) event.prompt = o.prompt as string | null;
  if (o.promptRedactionFailed === true) event.promptRedactionFailed = true;
  if (o.toolName !== undefined) event.toolName = o.toolName as string;
  if (o.filePath !== undefined) event.filePath = o.filePath as string;
  if (o.episodeId !== undefined) event.episodeId = o.episodeId as string;
  return event;
}
/**
 * A stream event as the webview sees it: re-redacted by the host, with the
 * workspace path cut to its folder name. Tool payloads are never present.
 */
export interface UiStreamEvent {
  at: number;
  trigger: string;
  sessionId: string;
  /** Last path segment of the redacted workspace root. */
  folder: string;
  prompt?: string | null;
  toolName?: string;
  filePath?: string;
}
/** True when `value` has the shape of a `UiStreamEvent`. */
export function isUiStreamEvent(value: unknown): value is UiStreamEvent {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const o = value as Json;
  if (!isTime(o.at) || !isString(o.trigger) || !isString(o.sessionId) || !isString(o.folder)) return false;
  if (!isOptional(o.prompt, (v) => v === null || isString(v))) return false;
  return isOptional(o.toolName, isString) && isOptional(o.filePath, isString);
}
/** The stream line for an already redacted episode event. Pure. */
export function toStreamEvent(event: EpisodeEvent, cwd: string, episodeId?: string): StreamEvent {
  const out: StreamEvent = { v: 1, at: event.at, trigger: event.trigger, sessionId: event.sessionId, cwd };
  if (event.prompt !== undefined) {
    out.prompt = event.prompt === null ? null : event.prompt.slice(0, STREAM_PROMPT_MAX);
  }
  if (event.promptRedactionFailed === true) out.promptRedactionFailed = true;
  if (event.toolName !== undefined) out.toolName = event.toolName;
  if (event.filePath !== undefined) out.filePath = event.filePath;
  if (episodeId !== undefined) out.episodeId = episodeId;
  return out;
}
