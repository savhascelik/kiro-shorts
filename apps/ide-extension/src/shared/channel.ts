// One short of the channel page: its card, storyboard, scene script, whether
// it has a code scene, the folder name, whether it belongs to this window's
// folders, whether it was watched and whether this window's engine knows the story
// (only then can the rail act on it). Environment-neutral; the guard never throws.
import type { SceneScript } from "@kiro-shorts/scene-script";
import { isStoryCard, type StoryCard } from "./story";
import { isScriptOf, isStoryboard, type Storyboard } from "./storyboard";
/** Most entries one `channel` message carries. */
export const MAX_CHANNEL_ENTRIES = 100;
/** Most starred story ids kept, and the most one `starred` message carries. */
export const MAX_STARRED = 300;
export interface ChannelEntry {
  card: StoryCard;
  storyboard: Storyboard;
  /** The script the short plays (same rule as a posted short). */
  script: SceneScript;
  hasScene: boolean;
  /** Name of the story's folder (its last path segment). */
  folder: string;
  /** The story belongs to one of this window's folders. */
  here: boolean;
  watched: boolean;
  /** The story is one of this window's (a live entry): Go to file, Make short and Kiro chat work on it. */
  local: boolean;
}
const ENTRY_KEYS = ["card", "storyboard", "script", "hasScene", "folder", "here", "watched", "local"];
/** True when `value` is exactly a `ChannelEntry` whose storyboard and card are of the same story. */
export function isChannelEntry(value: unknown): value is ChannelEntry {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const o = value as Record<string, unknown>;
  const own = Object.keys(o);
  if (own.length !== ENTRY_KEYS.length || !ENTRY_KEYS.every((key) => Object.prototype.hasOwnProperty.call(o, key))) {
    return false;
  }
  if (!isStoryCard(o.card) || !isStoryboard(o.storyboard) || o.storyboard.storyId !== o.card.id) return false;
  if (!isScriptOf(o.script, o.storyboard)) return false;
  return typeof o.hasScene === "boolean" && typeof o.folder === "string" && typeof o.here === "boolean" && typeof o.watched === "boolean" && typeof o.local === "boolean";
}
