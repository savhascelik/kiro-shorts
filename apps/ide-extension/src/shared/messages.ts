// Typed protocol between the extension host and the Reels view (v0.1). Both
// sides run every incoming message through a guard; anything that fails it is
// dropped. Environment-neutral: no Node or DOM imports.
import { toEpisode, type Episode, type HookScope } from "./episode";
import { isViewState, type ViewState } from "./view-state";
/** Most episodes one `episodes` message carries. */
export const MAX_POSTED_EPISODES = 50;
export type HostMessage =
  | { type: "state"; state: ViewState }
  /** Newest first, at most `MAX_POSTED_EPISODES`. */
  | { type: "episodes"; episodes: Episode[] };
export type WebviewMessage =
  | { type: "ready" }
  | { type: "setup"; scope: HookScope }
  | { type: "dismissOnboarding" };
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
/** True when `value` is a message the webview may send to the host. */
export function isWebviewMessage(value: unknown): value is WebviewMessage {
  if (!isObject(value)) return false;
  switch (value.type) {
    case "ready":
    case "dismissOnboarding":
      return true;
    case "setup":
      return value.scope === "workspace" || value.scope === "global";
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
    default:
      return false;
  }
}
