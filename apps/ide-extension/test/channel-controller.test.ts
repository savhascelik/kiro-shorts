// ChannelController with a fake panel port, feed and layout; EditorLayout and
// ChannelPanel over the vscode stub.
import { beforeEach, describe, expect, it } from "vitest";
import type * as vscode from "vscode";
import { ChannelController } from "../src/host/channel/channel-controller";
import { ChannelPanel } from "../src/host/channel/channel-panel";
import { EditorLayout, MAXIMIZE_COMMAND } from "../src/host/channel/editor-layout";
import type { StoryFeed } from "../src/host/reels-controller";
import type { ChannelEntry } from "../src/shared/channel";
import type { HostMessage, WebviewMessage } from "../src/shared/messages";
import { DEFAULT_SETTINGS } from "../src/shared/settings";
import { CARD, STORYBOARD, scriptFor } from "./webview/story-fixtures";
import { READY_STATE } from "./webview/feed-fixtures";
import { EventEmitter, Uri, builtinCommands, executedCommands, resetStub, webviewPanels } from "./vscode-stub";
const ENTRY: ChannelEntry = {
  card: CARD,
  storyboard: STORYBOARD,
  script: scriptFor(STORYBOARD),
  hasScene: true,
  folder: "work",
  here: true,
  watched: false,
};
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));
let posts: HostMessage[];
let calls: string[];
let entries: ChannelEntry[];
let maximizeCalls: boolean[];
let ready: boolean;
const messages = new EventEmitter<WebviewMessage>();
const visibility = new EventEmitter<boolean>();
const disposals = new EventEmitter<void>();
const feedChanges = new EventEmitter<void>();
const shortsReady = new EventEmitter<void>();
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
      open: () => void calls.push("panel.open"),
      post: async (message) => (ready ? (posts.push(message), true) : false),
      onMessage: messages.event,
      onVisibilityChange: visibility.event,
      onDispose: disposals.event,
    },
    state: () => READY_STATE,
    entries: () => entries,
    feed,
    settings: { read: () => DEFAULT_SETTINGS, onChange: settingsChanges.event },
    actions: {
      markWatched: (id) => void calls.push(`watched:${id}`),
      openChannel: async () => void calls.push("openChannel"),
      openSettings: async () => void calls.push("openSettings"),
      narrateInChat: async (id) => void calls.push(`chat:${id}`),
    },
    layout: {
      setMaximized: async (on) => {
        maximizeCalls.push(on);
        return on && builtinCommands.includes(MAXIMIZE_COMMAND);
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
  maximizeCalls = [];
  ready = false;
});
describe("ChannelController", () => {
  it("answers ready with the state and the entries, and reposts entries on every change while ready", async () => {
    const channel = controller();
    feedChanges.fire();
    expect(posts).toEqual([]);
    await send({ type: "ready" });
    expect(posts).toEqual([{ type: "state", state: READY_STATE }, { type: "channel", entries: [ENTRY] }]);
    posts.length = 0;
    entries = [];
    feedChanges.fire();
    shortsReady.fire();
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
    channel.open();
    expect(calls).toEqual(["open:100-s1", "make:100-s1", "watched:100-s1", "openSettings", "chat:100-s1", "panel.open"]);
    channel.dispose();
  });
  it("maximizes for the fullscreen fallback, answers with the layout, and restores when the panel closes", async () => {
    builtinCommands.push(MAXIMIZE_COMMAND);
    const channel = controller();
    await send({ type: "ready" });
    await send({ type: "maximize", on: true });
    expect(posts.at(-1)).toEqual({ type: "layout", maximized: true });
    disposals.fire();
    await settle();
    expect(maximizeCalls).toEqual([true, false]);
    channel.dispose();
  });
});
describe("EditorLayout", () => {
  it("toggles the maximized editor group only when the command exists and the state changes", async () => {
    const layout = new EditorLayout();
    expect(await layout.setMaximized(true)).toBe(false);
    expect(executedCommands).toEqual([]);
    builtinCommands.push(MAXIMIZE_COMMAND);
    expect(await layout.setMaximized(false)).toBe(false);
    expect(await layout.setMaximized(true)).toBe(true);
    expect(await layout.setMaximized(true)).toBe(true);
    expect(await layout.setMaximized(false)).toBe(false);
    expect(executedCommands.map((call) => call.id)).toEqual([MAXIMIZE_COMMAND, MAXIMIZE_COMMAND]);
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
    panel.open();
    expect(webviewPanels).toHaveLength(1);
    const fake = webviewPanels[0];
    expect(fake?.reveals).toBe(1);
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
    panel.open();
    expect(webviewPanels).toHaveLength(2);
    panel.dispose();
  });
});
