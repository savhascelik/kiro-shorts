// Wiring of the channel page: its entries come from this window's stories
// with a short, the v2 records every window stored in the short cache, the
// watched and hidden files and this window's folder keys.
import * as vscode from "vscode";
import { MAX_CHANNEL_ENTRIES } from "../shared/channel";
import type { StoredFolder } from "../shared/stored-short";
import type { ViewState } from "../shared/view-state";
import { buildChannelEntries } from "./channel/channel-entries";
import type { DemoMode } from "./demo/demo-mode";
import { ChannelController } from "./channel/channel-controller";
import type { ChannelPanel } from "./channel/channel-panel";
import { EditorLayout } from "./channel/editor-layout";
import { folderKey, folderName } from "./channel/folder-key";
import type { MarkStore } from "./channel/mark-store";
import type { WatchedStore } from "./channel/watched-store";
import type { ShortStore } from "./narrator/short-store";
import type { SettingsPort, StoryFeed } from "./reels-controller";
import type { Shorts } from "./shorts";
import type { StoryEngine } from "./story/story-engine";
import type { ViewActions } from "./view-messages";
import { starredIds } from "./wire-actions";
export interface ChannelWiring {
  panel: ChannelPanel;
  engine: StoryEngine;
  shorts: Shorts;
  store: ShortStore;
  watched: WatchedStore;
  starred: MarkStore;
  hidden: MarkStore;
  feed: StoryFeed;
  settings: SettingsPort;
  actions: ViewActions;
  state(): ViewState;
  demo: DemoMode;
}
/** The key and name a stored short records for the folder at `root`. */
export function storedFolder(root: string): StoredFolder {
  return { key: folderKey(root), name: folderName(root) };
}
export function wireChannel(wiring: ChannelWiring): ChannelController {
  const { panel, engine, shorts, store, watched, starred, hidden, feed, settings, actions, state, demo } = wiring;
  const hereKeys = (): Set<string> =>
    new Set((vscode.workspace.workspaceFolders ?? []).map((folder) => folderKey(folder.uri.fsPath)));
  return new ChannelController({
    panel,
    state,
    feed,
    settings,
    actions,
    layout: new EditorLayout(),
    starred: () => starredIds(starred),
    entries: () =>
      demo.active()
        ? demo.entries()
        : buildChannelEntries({
        live: shorts.liveEntries(engine.worthy()),
        snapshots: store.snapshots(),
        watched: watched.ids(),
        hidden: hidden.ids(),
        hereKeys: hereKeys(),
        animated: settings.read().animated,
        max: MAX_CHANNEL_ENTRIES,
      }),
  });
}
