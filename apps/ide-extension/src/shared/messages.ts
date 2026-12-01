// Typed protocol between the extension host and the Reels view (v0.1). Both
// sides run every incoming message through a guard; anything that fails it is
// dropped. Environment-neutral: no Node or DOM imports.
import { toEpisode, type Episode, type HookScope } from "./episode";
import { isEpisodeReel, type EpisodeReel } from "./episode-reel";
import { isUiStreamEvent, type UiStreamEvent } from "./stream";
import { isViewState, type ViewState } from "./view-state";
/** Most episodes one `episodes` message carries. */
export const MAX_POSTED_EPISODES = 50;
/** Most events one `stream` message carries. */
export const MAX_POSTED_STREAM_EVENTS = 300;
export type HostMessage =
  | { type: "state"; state: ViewState }
  /** Newest first, at most `MAX_POSTED_EPISODES`. */
  | { type: "episodes"; episodes: Episode[] }
  /** Answer to `openEpisode`; null when the trees are missing or git failed. */
  | { type: "episodeReel"; id: string; reel: EpisodeReel | null }
  /** Cross-window events, oldest first; `enabled` is false without the stream folder. */
  | { type: "stream"; events: UiStreamEvent[]; enabled: boolean }
  /** Answer to `openRun`; null when no episode file belongs to the run. */
  | { type: "runEpisode"; sessionId: string; at: number; episode: Episode | null };
export type WebviewMessage =
  | { type: "ready" }
  | { type: "setup"; scope: HookScope }
  | { type: "dismissOnboarding" }
  /** The "All windows" filter was chosen; the host re-checks the stream folder. */
  | { type: "showAllWindows" }
  | { type: "openEpisode"; id: string }
  /** `line` is 1-based; null opens the file at the top. */
  | { type: "openFile"; episodeId: string; path: string; line: number | null }
  | { type: "openRun"; sessionId: string; at: number };
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const isString = (value: unknown): value is string => typeof value === "string";
const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isLine = (value: unknown): boolean =>
  value === null || (typeof value === "number" && Number.isInteger(value) && value >= 1);
/** True when `value` is a message the webview may send to the host. */
export function isWebviewMessage(value: unknown): value is WebviewMessage {
  if (!isObject(value)) return false;
  switch (value.type) {
    case "ready":
    case "dismissOnboarding":
    case "showAllWindows":
      return true;
    case "setup":
      return value.scope === "workspace" || value.scope === "global";
    case "openEpisode":
      return isString(value.id);
    case "openFile":
      return isString(value.episodeId) && isString(value.path) && isLine(value.line);
    case "openRun":
      return isString(value.sessionId) && isTime(value.at);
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
    case "episodes":
      return (
        Array.isArray(value.episodes) &&
        value.episodes.length <= MAX_POSTED_EPISODES &&
        value.episodes.every((episode) => toEpisode(episode) !== null)
      );
    case "episodeReel":
      return isString(value.id) && (value.reel === null || isEpisodeReel(value.reel));
    case "stream":
      return (
        Array.isArray(value.events) &&
        value.events.length <= MAX_POSTED_STREAM_EVENTS &&
        value.events.every(isUiStreamEvent) &&
        typeof value.enabled === "boolean"
      );
    case "runEpisode":
      return (
        isString(value.sessionId) &&
        isTime(value.at) &&
        (value.episode === null || toEpisode(value.episode) !== null)
      );
    default:
      return false;
  }
}
