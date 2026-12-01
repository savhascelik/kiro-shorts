// A short as it is stored in the global short cache (v2): the storyboard plus
// what a window needs to play it without the story's git trees: a card
// snapshot, the shown code scene and its file, and the folder it belongs to.
// Every Kiro window of the extension shares the cache, so the channel lists
// shorts of other folders from these records. Environment-neutral; the
// guard never throws.
import type { Scene } from "@kiro-shorts/core-parser";
import type { SceneScript } from "@kiro-shorts/scene-script";
import { isStoryCard, isStoryFile, type StoryCard, type StoryFile } from "./story";
import { isCodeScene, isScriptOf, isStoryboard, type Storyboard } from "./storyboard";
/** sha256 of the normalized folder path, first 16 hex characters. */
export const FOLDER_KEY = /^[0-9a-f]{16}$/;
export interface StoredFolder {
  key: string;
  /** Last segment of the folder path. */
  name: string;
}
export interface StoredShort {
  v: 2;
  storyboard: Storyboard;
  /** The story card when the short was stored. */
  card: StoryCard;
  scene: Scene | null;
  file: StoryFile | null;
  folder: StoredFolder;
  /** When the record was written (ms). */
  savedAt: number;
  /** The narrator's scene script of an animated AI short, else null (the deterministic script is rebuilt). */
  script: SceneScript | null;
}
type Json = Record<string, unknown>;
function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function hasKeys(o: Json, keys: readonly string[]): boolean {
  const own = Object.keys(o);
  return own.length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(o, key));
}
const RECORD_KEYS = ["v", "storyboard", "card", "scene", "file", "folder", "savedAt", "script"];
function isFolder(value: unknown): value is StoredFolder {
  if (!isObject(value) || !hasKeys(value, ["key", "name"])) return false;
  return typeof value.key === "string" && FOLDER_KEY.test(value.key) && typeof value.name === "string";
}
/** True when `value` is exactly a `StoredShort` whose storyboard and card are of the same story. */
export function isStoredShort(value: unknown): value is StoredShort {
  if (!isObject(value) || !hasKeys(value, RECORD_KEYS) || value.v !== 2) return false;
  if (!isStoryboard(value.storyboard) || !isStoryCard(value.card)) return false;
  if (value.storyboard.storyId !== value.card.id) return false;
  if (value.scene !== null && !isCodeScene(value.scene)) return false;
  if (value.file !== null && !isStoryFile(value.file)) return false;
  if (!isFolder(value.folder)) return false;
  if (typeof value.savedAt !== "number" || !Number.isFinite(value.savedAt)) return false;
  return value.script === null || isScriptOf(value.script, value.storyboard);
}
