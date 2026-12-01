// Typed protocol between the extension host and its webviews (the Reels view
// and the channel page). Both sides run every incoming message through a
// guard; anything that fails it is dropped. Environment-neutral: no Node or
// DOM imports. Cards and shorts carry titles, redacted workspace-relative
// paths, counts and storyboards: never a prompt or an absolute path.
import { isChannelEntry, MAX_CHANNEL_ENTRIES, MAX_STARRED, type ChannelEntry } from "./channel";
import type { HookScope } from "./episode";
import { isStoryAudio, type StoryAudio } from "./neural-audio";
import { isSettings, type Settings } from "./settings";
import { isStoryCard, type StoryCard } from "./story";
import { isShort, type Short } from "./storyboard";
import { isViewState, type ViewState } from "./view-state";
/** Most story cards one `stories` message carries. */
export const MAX_POSTED_STORIES = 50;
export type HostMessage =
  | { type: "state"; state: ViewState }
  /** Stories worth a short, newest first, at most `MAX_POSTED_STORIES`. */
  | { type: "stories"; stories: StoryCard[] }
  /** Answer to `openStory` and `makeShort`; `short` is null when the story has none yet. */
  | { type: "short"; storyId: string; short: Short | null; writing: boolean }
  /** The view title's gear: open the setup screen. */
  | { type: "showSettings" }
  /** The channel page's shorts, newest first, at most `MAX_CHANNEL_ENTRIES`. */
  | { type: "channel"; entries: ChannelEntry[] }
  /** Whether the host put the window in fullscreen (Zen mode) for the channel's theater layout. */
  | { type: "layout"; fullscreen: boolean }
  /** The other surface started a short: pause this one, so only one player plays. */
  | { type: "pause" }
  /** The short of story `id` just became ready (the feed shows its New short cue). */
  | { type: "newShort"; id: string }
  /** Ids of the starred shorts (every window), at most `MAX_STARRED`. */
  | { type: "starred"; ids: string[] }
  /** The neural narration audio of story `storyId` (null: none, play the system voice). */
  | { type: "audio"; storyId: string; audio: StoryAudio | null };
export type WebviewMessage =
  | { type: "ready" }
  /** The setup screen's Save button, the user's consent; `scope` null records nothing new. */
  | { type: "saveSetup"; settings: Settings; scope: HookScope | null }
  | { type: "checkNarrator" }
  | { type: "openStory"; id: string }
  | { type: "makeShort"; id: string }
  /** `path` is workspace-relative; `line` is 1-based, null opens the file at the top. */
  | { type: "openFile"; storyId: string; path: string; line: number | null }
  | { type: "openChannel" }
  /** Runs the Settings command (the setup screen in the Reels view). */
  | { type: "openSettings" }
  /** The short of story `id` played to its end. */
  | { type: "watched"; id: string }
  /** Copy a narrator prompt for story `id` to paste into Kiro chat; nothing is sent to the chat. */
  | { type: "narrateInChat"; id: string }
  /** The channel's fullscreen fallback: enter Zen mode (and maximize the group), or restore the layout. */
  | { type: "fullscreen"; on: boolean }
  /** A short started playing on this surface. */
  | { type: "playing" }
  /** Star (`on`) or unstar the short of story `id`. */
  | { type: "star"; id: string; on: boolean }
  /** Delete the cached short of story `id` and hide the story; never touches the workspace. */
  | { type: "deleteShort"; id: string }
  /** Undo a recent `deleteShort` of story `id`. */
  | { type: "undoDelete"; id: string }
  /** The short of story `id` is shown: send its neural audio when there is any. */
  | { type: "audioRequest"; id: string }
  /** Enter (`on`) or leave Demo mode, which plays the bundled demo shorts. */
  | { type: "demo"; on: boolean };
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const isString = (value: unknown): value is string => typeof value === "string";
const isId = (value: unknown): value is string => isString(value) && value !== "";
const isLine = (value: unknown): boolean =>
  value === null || (typeof value === "number" && Number.isInteger(value) && value >= 1);
/** True when `value` is a message the webview may send to the host. */
export function isWebviewMessage(value: unknown): value is WebviewMessage {
  if (!isObject(value)) return false;
  switch (value.type) {
    case "ready":
    case "checkNarrator":
    case "openChannel":
    case "openSettings":
    case "playing":
      return true;
    case "fullscreen":
    case "demo":
      return typeof value.on === "boolean";
    case "saveSetup":
      return isSettings(value.settings) && (value.scope === null || value.scope === "workspace" || value.scope === "global");
    case "openStory":
    case "makeShort":
    case "watched":
    case "narrateInChat":
    case "deleteShort":
    case "undoDelete":
    case "audioRequest":
      return isId(value.id);
    case "star":
      return isId(value.id) && typeof value.on === "boolean";
    case "openFile":
      return isId(value.storyId) && isString(value.path) && value.path !== "" && isLine(value.line);
    default:
      return false;
  }
}
/** True when `value` is a message the host may send to the webview. */
export function isHostMessage(value: unknown): value is HostMessage {
  if (!isObject(value)) return false;
  switch (value.type) {
    case "state":
      return isViewState(value.state);
    case "stories":
      return (
        Array.isArray(value.stories) &&
        value.stories.length <= MAX_POSTED_STORIES &&
        value.stories.every((story) => isStoryCard(story))
      );
    case "short":
      return isId(value.storyId) && (value.short === null || isShort(value.short)) && typeof value.writing === "boolean";
    case "showSettings":
    case "pause":
      return true;
    case "newShort":
      return isId(value.id);
    case "starred":
      return Array.isArray(value.ids) && value.ids.length <= MAX_STARRED && value.ids.every(isId);
    case "channel":
      return (
        Array.isArray(value.entries) &&
        value.entries.length <= MAX_CHANNEL_ENTRIES &&
        value.entries.every((entry) => isChannelEntry(entry))
      );
    case "layout":
      return typeof value.fullscreen === "boolean";
    case "audio":
      return isId(value.storyId) && (value.audio === null || isStoryAudio(value.audio));
    default:
      return false;
  }
}
