// The webview messages that the Reels view and the channel page both send:
// open or make a story's short, open one of its files, mark a short watched,
// open the channel, open the settings, narrate a story in Kiro chat, and say
// that a short started playing (so the other surface pauses).
import type { WebviewMessage } from "../shared/messages";
import { openEpisodeFile } from "./open-file";
import type { WebviewSurface } from "./webview-html";
/** The shorts of the stories, as both surfaces use them. */
export interface ShortsFeed {
  /** Workspace folder of a story. */
  root(id: string): string | undefined;
  open(id: string): Promise<void>;
  make(id: string): Promise<void>;
}
/** Actions behind the rail and channel buttons. */
export interface ViewActions {
  markWatched(id: string): void;
  openChannel(): Promise<unknown>;
  openSettings(): Promise<unknown>;
  /** Copies a narrator prompt for Kiro chat; nothing is sent to the chat. */
  narrateInChat(id: string): Promise<unknown>;
  /** A short started on `surface`; the other surface pauses its player. */
  playing(surface: WebviewSurface): void;
}
/** Handles `message` when it is one of the shared messages; false otherwise. */
export async function handleViewMessage(
  message: WebviewMessage,
  feed: ShortsFeed,
  actions: ViewActions,
  surface: WebviewSurface,
): Promise<boolean> {
  switch (message.type) {
    case "openStory":
      await feed.open(message.id);
      return true;
    case "makeShort":
      await feed.make(message.id);
      return true;
    case "openFile": {
      const root = feed.root(message.storyId);
      if (root !== undefined) await openEpisodeFile(root, message.path, message.line);
      return true;
    }
    case "watched":
      actions.markWatched(message.id);
      return true;
    case "openChannel":
      await actions.openChannel();
      return true;
    case "openSettings":
      await actions.openSettings();
      return true;
    case "narrateInChat":
      await actions.narrateInChat(message.id);
      return true;
    case "playing":
      actions.playing(surface);
      return true;
    default:
      return false;
  }
}
