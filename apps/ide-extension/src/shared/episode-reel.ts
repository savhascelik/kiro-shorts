// Reel data of one episode, built by the host from the episode's git trees and
// posted to the webview. Environment-neutral: no Node or DOM imports, and the
// core-parser import is type-only, so the webview bundle gains no code.
import type { Scene } from "@kiro-shorts/core-parser";
/** One changed file of an episode, with the line to open it at. */
export interface EpisodeFile {
  /** git name-status letter: A, M, D, ... */
  status: string;
  /** Redacted path relative to the episode's workspace folder. */
  path: string;
  /** First changed line (1-based) in the new file; null for deletions or no hunk. */
  line: number | null;
  added: number;
  removed: number;
}
export interface EpisodeReel {
  /** Code scenes only, at most 3, from `buildChangeSetScenes`. */
  scenes: Scene[];
  /** Follows the episode's `changes` order. */
  files: EpisodeFile[];
}
type Json = Record<string, unknown>;
function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const isString = (value: unknown): value is string => typeof value === "string";
const isCount = (value: unknown): boolean => typeof value === "number" && Number.isInteger(value) && value >= 0;
function isCodeStep(value: unknown): boolean {
  return (
    isObject(value) &&
    Array.isArray(value.code) &&
    value.code.every(isString) &&
    typeof value.startLine === "number" &&
    Number.isInteger(value.startLine)
  );
}
function isCodeScene(value: unknown): boolean {
  if (!isObject(value) || value.kind !== "code") return false;
  const duration = value.durationInFrames;
  if (typeof duration !== "number" || !Number.isInteger(duration) || duration <= 0) return false;
  if (!isString(value.path) || !isString(value.language)) return false;
  if (value.title !== undefined && !isString(value.title)) return false;
  return isCodeStep(value.before) && isCodeStep(value.after);
}
function isEpisodeFile(value: unknown): boolean {
  if (!isObject(value) || !isString(value.status) || !isString(value.path)) return false;
  const line = value.line;
  if (line !== null && !(typeof line === "number" && Number.isInteger(line) && line >= 1)) return false;
  return isCount(value.added) && isCount(value.removed);
}
/** True when `value` has the shape of an `EpisodeReel` with code scenes only. */
export function isEpisodeReel(value: unknown): value is EpisodeReel {
  return (
    isObject(value) &&
    Array.isArray(value.scenes) &&
    value.scenes.every(isCodeScene) &&
    Array.isArray(value.files) &&
    value.files.every(isEpisodeFile)
  );
}
