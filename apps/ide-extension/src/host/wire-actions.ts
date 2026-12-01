// The actions behind the rail and channel buttons, shared by the Reels view
// and the channel page: mark watched, open the channel or the settings,
// narrate in Kiro chat, pause the other surface's player, star a short, and
// delete a cached short or undo that. Stars and hidden marks live in global
// storage (`channel/starred.json`, `channel/hidden.json`).
import * as vscode from "vscode";
import { MAX_STARRED } from "../shared/channel";
import type { HostMessage } from "../shared/messages";
import type { MarkStore } from "./channel/mark-store";
import type { ShortDeletion } from "./channel/short-deletion";
import type { ViewActions } from "./view-messages";
interface Surface {
  post(message: HostMessage): Promise<unknown>;
  readonly isVisible: boolean;
}
export interface ActionsWiring {
  view: Surface;
  panel: Surface;
  watched: MarkStore;
  starred: MarkStore;
  deletion: ShortDeletion;
  /** The channel controller (created after the actions). */
  channel(): { postEntries(): Promise<void> };
  /** The Kiro chat narration (created after the actions). */
  chat(): { narrateInChat(id: string): Promise<unknown> };
  now(): number;
}
/** The starred ids as one `starred` message. */
export function starredIds(starred: MarkStore): string[] {
  return [...starred.ids()].slice(0, MAX_STARRED);
}
export function createViewActions(wiring: ActionsWiring): ViewActions {
  const { view, panel, watched, starred, deletion, now } = wiring;
  return {
    markWatched: (id) => {
      watched.mark(id, now());
      void wiring.channel().postEntries();
    },
    openChannel: () => Promise.resolve(vscode.commands.executeCommand("kiroShorts.openChannel")),
    openSettings: () => Promise.resolve(vscode.commands.executeCommand("kiroShorts.openSettings")),
    narrateInChat: (id) => wiring.chat().narrateInChat(id),
    // One player at a time: a short that starts on one surface pauses the other.
    // One that autoplays on a hidden surface is paused itself instead.
    playing: (surface) => {
      const [from, other] = surface === "feed" ? [view, panel] : [panel, view];
      void (from.isVisible ? other : from).post({ type: "pause" });
    },
    star: async (id, on) => {
      if (on) starred.mark(id, now());
      else starred.unmark(id);
      const message: HostMessage = { type: "starred", ids: starredIds(starred) };
      await Promise.all([view.post(message), panel.post(message)]);
      await wiring.channel().postEntries();
    },
    // Both surfaces repost their cards and entries through the shorts' change event.
    deleteShort: async (id) => void deletion.delete(id),
    undoDelete: async (id) => void deletion.undo(id),
  };
}
