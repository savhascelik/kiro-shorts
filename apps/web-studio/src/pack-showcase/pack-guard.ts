// Guards of the demo pack files. Strict like the extension's own guards
// (exact keys, bounded text) and never throwing; a short that fails is left
// out of the showcase instead of breaking it.
import { isSceneScript } from "@kiro-shorts/scene-script";
import type { LoadedShort, PackManifest, PackShort, PackWords } from "./pack-types";

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === "string";
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;
const isOneOf = (values: readonly string[], value: unknown): boolean => isString(value) && values.includes(value);

function hasKeys(o: Json, keys: readonly string[]): boolean {
  const own = Object.keys(o);
  return own.length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(o, key));
}

export const BEAT_KINDS = ["hook", "work", "code", "result"] as const;
export const MOODS = ["triumphant", "eerie", "playful", "calm"] as const;
export const PERSONAS = ["crypt-keeper", "mad-scientist", "ghost"] as const;
export const MAX_NARRATION_CHARS = 160;
export const MAX_TITLE_CHARS = 60;

const BOARD_KEYS = ["v", "storyId", "memberIds", "source", "model", "title", "language", "persona", "mood", "beats", "codeMoment", "fallbackReason"];

function isBeat(value: unknown): boolean {
  if (!isObject(value) || !hasKeys(value, ["kind", "narration"]) || !isOneOf(BEAT_KINDS, value.kind)) return false;
  return isString(value.narration) && value.narration.length >= 1 && value.narration.length <= MAX_NARRATION_CHARS;
}

function isBoard(value: unknown): boolean {
  if (!isObject(value) || !hasKeys(value, BOARD_KEYS) || value.v !== 1) return false;
  if (!isString(value.storyId) || value.storyId === "" || !Array.isArray(value.memberIds) || !value.memberIds.every(isString)) return false;
  if (value.source !== "ai" && value.source !== "template") return false;
  if (value.model !== null && !isString(value.model)) return false;
  if (!isString(value.title) || value.title.length < 1 || value.title.length > MAX_TITLE_CHARS) return false;
  if (!isString(value.language) || !isOneOf(PERSONAS, value.persona) || !isOneOf(MOODS, value.mood)) return false;
  const beats = value.beats;
  if (!Array.isArray(beats) || beats.length < 3 || beats.length > 6 || !beats.every(isBeat)) return false;
  if (value.codeMoment !== null && !isCount(value.codeMoment)) return false;
  return value.source === "ai" ? value.fallbackReason === null : value.fallbackReason === null || isString(value.fallbackReason);
}

function isFile(value: unknown): boolean {
  if (!isObject(value) || !hasKeys(value, ["status", "path", "line", "added", "removed"])) return false;
  const line = value.line;
  const lineOk = line === null || (typeof line === "number" && Number.isInteger(line) && line >= 1);
  return isOneOf(["A", "M", "D", "R"], value.status) && isString(value.path) && lineOk && isCount(value.added) && isCount(value.removed);
}

const CARD_KEYS = ["id", "kind", "title", "startedAt", "endedAt", "turns", "steps", "complete", "files", "totals", "testRuns", "short", "narrator", "notice"];

function isCard(value: unknown): boolean {
  if (!isObject(value) || !hasKeys(value, CARD_KEYS) || !isString(value.id) || !isString(value.title)) return false;
  if (!isOneOf(["workflow-run", "session"], value.kind) || !isCount(value.turns) || !isCount(value.steps)) return false;
  if (typeof value.startedAt !== "number" || typeof value.endedAt !== "number" || typeof value.complete !== "boolean") return false;
  if (!Array.isArray(value.files) || value.files.length > 8 || !value.files.every(isFile)) return false;
  const totals = value.totals;
  if (totals !== null && !(isObject(totals) && hasKeys(totals, ["files", "added", "removed"]) && isCount(totals.files) && isCount(totals.added) && isCount(totals.removed))) return false;
  const runs = value.testRuns;
  if (!isObject(runs) || !hasKeys(runs, ["passed", "failed"]) || !isCount(runs.passed) || !isCount(runs.failed)) return false;
  return isOneOf(["none", "writing", "ready"], value.short) && (value.narrator === null || isOneOf(["ai", "template"], value.narrator)) && (value.notice === null || isString(value.notice));
}

function isCodeStep(value: unknown): boolean {
  return isObject(value) && Array.isArray(value.code) && value.code.every(isString) && typeof value.startLine === "number" && Number.isInteger(value.startLine);
}

function isCodeScene(value: unknown): boolean {
  if (!isObject(value) || value.kind !== "code") return false;
  const duration = value.durationInFrames;
  if (typeof duration !== "number" || !Number.isInteger(duration) || duration <= 0) return false;
  if (!isString(value.path) || !isString(value.language) || (value.title !== undefined && !isString(value.title))) return false;
  return isCodeStep(value.before) && isCodeStep(value.after);
}

/** True when `value` is a StoredShort whose storyboard, card and scene script belong together. */
export function isPackShort(value: unknown): value is PackShort {
  if (!isObject(value) || !hasKeys(value, ["v", "storyboard", "card", "scene", "file", "folder", "savedAt", "script"]) || value.v !== 2) return false;
  if (!isBoard(value.storyboard) || !isCard(value.card)) return false;
  const board = value.storyboard as unknown as PackShort["storyboard"];
  if (board.storyId !== (value.card as unknown as PackShort["card"]).id) return false;
  if (value.scene !== null && !isCodeScene(value.scene)) return false;
  if (value.file !== null && !isFile(value.file)) return false;
  const folder = value.folder;
  if (!isObject(folder) || !hasKeys(folder, ["key", "name"]) || !isString(folder.key) || !/^[0-9a-f]{16}$/.test(folder.key) || !isString(folder.name)) return false;
  if (typeof value.savedAt !== "number" || !Number.isFinite(value.savedAt)) return false;
  return value.script !== null && isSceneScript(value.script, board.beats.map((beat) => beat.kind));
}

/** Entries of the manifest that name a safe relative file; null when it is not a v1 manifest. */
export function readManifest(value: unknown): PackManifest | null {
  if (!isObject(value) || value.v !== 1 || !Array.isArray(value.shorts)) return null;
  const shorts: PackManifest["shorts"] = [];
  for (const entry of value.shorts) {
    if (!isObject(entry) || !isString(entry.storyId) || !isString(entry.file)) return null;
    if (!/^shorts\/[A-Za-z0-9._-]+\.json$/.test(entry.file) || entry.file.includes("..")) return null;
    if (entry.curated !== undefined && typeof entry.curated !== "boolean") return null;
    shorts.push(entry.curated === undefined ? { storyId: entry.storyId, file: entry.file } : { storyId: entry.storyId, file: entry.file, curated: entry.curated });
  }
  return { v: 1, shorts };
}

/** True when `value` is the `{ v: 1, words }` file of a beat, with ordered, non-negative times. */
export function isPackWords(value: unknown): value is PackWords {
  if (!isObject(value) || !hasKeys(value, ["v", "words"]) || value.v !== 1 || !Array.isArray(value.words)) return false;
  let last = 0;
  return value.words.every((word: unknown) => {
    if (!isObject(word) || !hasKeys(word, ["word", "startMs", "endMs"]) || !isString(word.word) || word.word === "") return false;
    const { startMs, endMs } = word;
    if (typeof startMs !== "number" || typeof endMs !== "number" || !(startMs >= last) || !(endMs >= startMs)) return false;
    last = startMs;
    return true;
  });
}

export const asLoaded = (entry: { storyId: string; curated?: boolean }, record: PackShort): LoadedShort => ({
  storyId: entry.storyId,
  curated: entry.curated === true,
  record,
});
