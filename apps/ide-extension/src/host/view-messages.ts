// The webview messages that the Reels view and the channel page both send:
// open or make a story's short, open one of its files, mark a short watched,
// open the channel, open the settings, narrate a story in Kiro chat, say
// that a short started playing (so the other surface pauses), star a short,
// and delete a cached short or undo that.
import type { WebviewMessage } from "../shared/messages";
import { openEpisodeFile } from "./open-file";
import type { WebviewSurface } from "./webview-html";
/** The shorts of the stories, as both surfaces use them. */
export interface ShortsFeed {
  /** Workspace folder of a story. */
  root(id: string): string | undefined;
  open(id: string): Promise<void>;
  make(id: string): Promise<void>;
  /** Posts the neural audio of a story's short (or null). */
  audio?(id: string): Promise<void>;
  /** Enters or leaves Demo mode. */
  setDemo?(on: boolean): Promise<void>;
}
/** Actions behind the rail and channel buttons. */
export interface ViewActions {
  markWatched(id: string): void;
  openChannel(): Promise<unknown>;
  openSettings(): Promise<unknown>;
  /** Copies a narrator prompt for Kiro chat; nothing is sent to the chat. */
  narrateInChat(id: string): Promise<unknown>;
  /** A short started on `surface`; the other surface pauses its player, or `surface` itself when it is hidden. */
  playing(surface: WebviewSurface): void;
  /** Stars (`on`) or unstars a short; both surfaces get the new starred ids. */
  star(id: string, on: boolean): Promise<unknown>;
  /** Deletes the cached short of a story and hides the story; never touches the workspace. */
  deleteShort(id: string): Promise<unknown>;
  /** Undoes a recent delete. */
  undoDelete(id: string): Promise<unknown>;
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
    case "audioRequest":
      await feed.audio?.(message.id);
      return true;
    case "demo":
      await feed.setDemo?.(message.on);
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
    case "star":
      await actions.star(message.id, message.on);
      return true;
    case "deleteShort":
      await actions.deleteShort(message.id);
      return true;
    case "undoDelete":
      await actions.undoDelete(message.id);
      return true;
    default:
      return false;
  }
}
