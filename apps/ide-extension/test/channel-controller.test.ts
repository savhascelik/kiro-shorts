// ChannelController with a fake panel port, feed and layout; EditorLayout and
// ChannelPanel over the vscode stub.
import { beforeEach, describe, expect, it } from "vitest";
import type * as vscode from "vscode";
import { ChannelController } from "../src/host/channel/channel-controller";
import { ChannelPanel } from "../src/host/channel/channel-panel";
import { EXIT_ZEN_COMMAND, EditorLayout, MAXIMIZE_COMMAND, ZEN_COMMAND } from "../src/host/channel/editor-layout";
import type { StoryFeed } from "../src/host/reels-controller";
import type { ChannelEntry } from "../src/shared/channel";
import type { HostMessage, WebviewMessage } from "../src/shared/messages";
import { DEFAULT_SETTINGS, type Settings } from "../src/shared/settings";
import { CARD, STORYBOARD, scriptFor } from "./webview/story-fixtures";
import { READY_STATE } from "./webview/feed-fixtures";
import { EventEmitter, Uri, ViewColumn, builtinCommands, executedCommands, resetStub, webviewPanels } from "./vscode-stub";
const ENTRY: ChannelEntry = {
  card: CARD,
  storyboard: STORYBOARD,
  script: scriptFor(STORYBOARD),
  hasScene: true,
  folder: "work",
  here: true,
  watched: false,
  local: true,
};
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));
let posts: HostMessage[];
let calls: string[];
let entries: ChannelEntry[];
let fullscreenCalls: boolean[];
let ready: boolean;
let settings: Settings;
const messages = new EventEmitter<WebviewMessage>();
const visibility = new EventEmitter<boolean>();
const disposals = new EventEmitter<void>();
const feedChanges = new EventEmitter<void>();
const shortsReady = new EventEmitter<string>();
const settingsChanges = new EventEmitter<void>();
function controller(): ChannelController {
  const feed: StoryFeed = {
    loaded: () => true,
    cards: () => [],
    root: () => "/work",
    open: async (id) => void calls.push(`open:${id}`),
    make: async (id) => void calls.push(`make:${id}`),
    onChange: feedChanges.event,
    onReady: shortsReady.event,
  };
  return new ChannelController({
    panel: {
      get isReady() {
        return ready;
      },
      open: (location) => void calls.push(`panel.open:${location}`),
      post: async (message) => (ready ? (posts.push(message), true) : false),
      onMessage: messages.event,
      onVisibilityChange: visibility.event,
      onDispose: disposals.event,
    },
    state: () => READY_STATE,
    entries: () => entries,
    feed,
    settings: { read: () => settings, onChange: settingsChanges.event },
    actions: {
      markWatched: (id) => void calls.push(`watched:${id}`),
      openChannel: async () => void calls.push("openChannel"),
      openSettings: async () => void calls.push("openSettings"),
      narrateInChat: async (id) => void calls.push(`chat:${id}`),
      playing: (surface) => void calls.push(`playing:${surface}`),
      star: async (id, on) => void calls.push(`star:${id}:${on}`),
      deleteShort: async (id) => void calls.push(`delete:${id}`),
      undoDelete: async (id) => void calls.push(`undo:${id}`),
    },
    starred: () => ["100-s1"],
    layout: {
      setFullscreen: async (on) => {
        fullscreenCalls.push(on);
        return on && builtinCommands.includes(ZEN_COMMAND);
      },
    },
  });
}
async function send(message: WebviewMessage): Promise<void> {
  if (message.type === "ready") ready = true;
  messages.fire(message);
  await settle();
}
beforeEach(() => {
  resetStub();
  posts = [];
  calls = [];
  entries = [ENTRY];
  fullscreenCalls = [];
  ready = false;
  settings = { ...DEFAULT_SETTINGS };
});
describe("ChannelController", () => {
  it("answers ready with the state and the entries, and reposts entries on every change while ready", async () => {
    const channel = controller();
    feedChanges.fire();
    expect(posts).toEqual([]);
    await send({ type: "ready" });
    expect(posts).toEqual([
      { type: "state", state: READY_STATE },
      { type: "starred", ids: ["100-s1"] },
      { type: "channel", entries: [ENTRY] },
    ]);
    posts.length = 0;
    entries = [];
    feedChanges.fire();
    shortsReady.fire("100-s1");
    visibility.fire(true);
    visibility.fire(false);
    await settle();
    expect(posts.map((message) => message.type)).toEqual(["channel", "channel", "channel"]);
    settingsChanges.fire();
    await settle();
    expect(posts.slice(-2).map((message) => message.type)).toEqual(["state", "channel"]);
    channel.dispose();
  });
  it("hands the shared messages to the feed and the actions, and opens the panel", async () => {
    const channel = controller();
    await send({ type: "ready" });
    await send({ type: "openStory", id: "100-s1" });
    await send({ type: "makeShort", id: "100-s1" });
    await send({ type: "watched", id: "100-s1" });
    await send({ type: "openSettings" });
    await send({ type: "narrateInChat", id: "100-s1" });
    await send({ type: "star", id: "100-s1", on: false });
    await send({ type: "deleteShort", id: "100-s1" });
    await send({ type: "undoDelete", id: "100-s1" });
    channel.open();
    settings = { ...settings, channel: "beside" };
    channel.open();
    expect(calls).toEqual([
      "open:100-s1",
      "make:100-s1",
      "watched:100-s1",
      "openSettings",
      "chat:100-s1",
      "star:100-s1:false",
      "delete:100-s1",
      "undo:100-s1",
      "panel.open:editor",
      "panel.open:beside",
    ]);
    channel.dispose();
  });
  it("goes fullscreen for the page, answers with the layout, and restores when the panel closes", async () => {
    builtinCommands.push(ZEN_COMMAND);
    const channel = controller();
    await send({ type: "ready" });
    await send({ type: "fullscreen", on: true });
    expect(posts.at(-1)).toEqual({ type: "layout", fullscreen: true });
    disposals.fire();
    await settle();
    expect(fullscreenCalls).toEqual([true, false]);
    channel.dispose();
  });
  it("reports playing on the channel surface", async () => {
    const channel = controller();
    await send({ type: "ready" });
    await send({ type: "playing" });
    expect(calls).toEqual(["playing:channel"]);
    channel.dispose();
  });
});
describe("EditorLayout", () => {
  const ran = (): string[] => executedCommands.map((call) => call.id);
  it("enters Zen mode only with one editor group and leaves it on exit", async () => {
    builtinCommands.push(ZEN_COMMAND, EXIT_ZEN_COMMAND, MAXIMIZE_COMMAND);
    const layout = new EditorLayout(() => 1);
    expect(await layout.setFullscreen(true)).toBe(true);
    expect(await layout.setFullscreen(true)).toBe(true);
    expect(ran()).toEqual([ZEN_COMMAND]);
    expect(await layout.setFullscreen(false)).toBe(false);
    expect(await layout.setFullscreen(false)).toBe(false);
    expect(ran()).toEqual([ZEN_COMMAND, EXIT_ZEN_COMMAND]);
  });
  it("also maximizes the group with two groups and undoes both in reverse order", async () => {
    builtinCommands.push(ZEN_COMMAND, EXIT_ZEN_COMMAND, MAXIMIZE_COMMAND);
    const layout = new EditorLayout(() => 2);
    expect(await layout.setFullscreen(true)).toBe(true);
    expect(await layout.setFullscreen(false)).toBe(false);
    expect(ran()).toEqual([ZEN_COMMAND, MAXIMIZE_COMMAND, MAXIMIZE_COMMAND, EXIT_ZEN_COMMAND]);
  });
  it("runs nothing when the IDE lists none of the commands", async () => {
    const layout = new EditorLayout(() => 2);
    expect(await layout.setFullscreen(true)).toBe(false);
    expect(await layout.setFullscreen(false)).toBe(false);
    expect(ran()).toEqual([]);
  });
  it("runs exitZenMode once on exit even when the user already left Zen mode", async () => {
    builtinCommands.push(ZEN_COMMAND, EXIT_ZEN_COMMAND);
    const layout = new EditorLayout(() => 1);
    await layout.setFullscreen(true);
    // The user pressed Escape twice: Zen mode is off, the layout does not know.
    await layout.setFullscreen(false);
    expect(ran().filter((id) => id === EXIT_ZEN_COMMAND)).toHaveLength(1);
    expect(ran().filter((id) => id === ZEN_COMMAND)).toHaveLength(1);
  });
  it("toggles Zen mode off when exitZenMode is not listed", async () => {
    builtinCommands.push(ZEN_COMMAND);
    const layout = new EditorLayout(() => 1);
    await layout.setFullscreen(true);
    await layout.setFullscreen(false);
    expect(ran()).toEqual([ZEN_COMMAND, ZEN_COMMAND]);
  });
  it("counts one group when the IDE has no tab groups API", async () => {
    builtinCommands.push(ZEN_COMMAND, MAXIMIZE_COMMAND);
    const layout = new EditorLayout();
    await layout.setFullscreen(true);
    expect(ran()).toEqual([ZEN_COMMAND]);
  });
});
describe("ChannelPanel", () => {
  it("creates one panel, reveals it on a second open, posts only after ready and drops invalid messages", async () => {
    const panel = new ChannelPanel(Uri.file("/ext") as unknown as vscode.Uri);
    const received: WebviewMessage[] = [];
    const closed: string[] = [];
    panel.onMessage((message) => received.push(message));
    panel.onDispose(() => closed.push("closed"));
    panel.open();
    panel.open("beside");
    expect(webviewPanels).toHaveLength(1);
    const fake = webviewPanels[0];
    expect(fake?.reveals).toBe(1);
    expect(fake?.column).toBe(ViewColumn.Active);
    expect(fake?.webview.html).toContain('<div id="root" data-surface="channel"></div>');
    expect(await panel.post({ type: "channel", entries: [] })).toBe(false);
    fake?.send({ type: "probe" });
    fake?.send({ type: "ready" });
    expect(received).toEqual([{ type: "ready" }]);
    expect([panel.isReady, panel.isVisible]).toEqual([true, true]);
    expect(await panel.post({ type: "channel", entries: [] })).toBe(true);
    expect(fake?.posts).toEqual([{ type: "channel", entries: [] }]);
    fake?.dispose();
    expect([panel.isReady, panel.isVisible, closed]).toEqual([false, false, ["closed"]]);
    panel.open("beside");
    expect(webviewPanels).toHaveLength(2);
    expect(webviewPanels[1]?.column).toBe(ViewColumn.Beside);
    panel.dispose();
  });
});
