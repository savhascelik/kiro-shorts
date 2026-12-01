// Wiring of the channel page: its entries come from this window's stories
// with a short, the v2 records every window stored in the short cache, the
// watched file and this window's folder keys.
import * as vscode from "vscode";
import { MAX_CHANNEL_ENTRIES } from "../shared/channel";
import type { StoredFolder } from "../shared/stored-short";
import type { ViewState } from "../shared/view-state";
import { buildChannelEntries } from "./channel/channel-entries";
import { ChannelController } from "./channel/channel-controller";
import type { ChannelPanel } from "./channel/channel-panel";
import { EditorLayout } from "./channel/editor-layout";
import { folderKey, folderName } from "./channel/folder-key";
import type { WatchedStore } from "./channel/watched-store";
import type { ShortStore } from "./narrator/short-store";
import type { SettingsPort, StoryFeed } from "./reels-controller";
import type { Shorts } from "./shorts";
import type { StoryEngine } from "./story/story-engine";
import type { ViewActions } from "./view-messages";
export interface ChannelWiring {
  panel: ChannelPanel;
  engine: StoryEngine;
  shorts: Shorts;
  store: ShortStore;
  watched: WatchedStore;
  feed: StoryFeed;
  settings: SettingsPort;
  actions: ViewActions;
  state(): ViewState;
}
/** The key and name a stored short records for the folder at `root`. */
export function storedFolder(root: string): StoredFolder {
  return { key: folderKey(root), name: folderName(root) };
}
export function wireChannel({ panel, engine, shorts, store, watched, feed, settings, actions, state }: ChannelWiring): ChannelController {
  const hereKeys = (): Set<string> =>
    new Set((vscode.workspace.workspaceFolders ?? []).map((folder) => folderKey(folder.uri.fsPath)));
  return new ChannelController({
    panel,
    state,
    feed,
    settings,
    actions,
    layout: new EditorLayout(),
    entries: () =>
      buildChannelEntries({
        live: shorts.liveEntries(engine.worthy()),
        snapshots: store.snapshots(),
        watched: watched.ids(),
        hereKeys: hereKeys(),
        animated: settings.read().animated,
        max: MAX_CHANNEL_ENTRIES,
      }),
  });
}
