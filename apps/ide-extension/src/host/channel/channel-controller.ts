// Connects the channel page to the shorts. Answers `ready` with the view
// state and the channel entries; posts the entries again when the stories,
// a short, the settings or the watched state change, and when the page is
// shown (another window may have stored shorts meanwhile). The page's
// fullscreen asks for Zen mode (`editor-layout.ts`), and closing the page
// restores the layout. Entries are built only while the page is ready.
import type * as vscode from "vscode";
import type { ChannelEntry } from "../../shared/channel";
import type { HostMessage, WebviewMessage } from "../../shared/messages";
import type { ViewState } from "../../shared/view-state";
import type { SettingsPort, StoryFeed } from "../reels-controller";
import { handleViewMessage, type ViewActions } from "../view-messages";
/** The parts of the channel panel the controller uses. */
export interface ChannelPort {
  readonly isReady: boolean;
  open(): void;
  post(message: HostMessage): Promise<boolean>;
  onMessage(listener: (message: WebviewMessage) => void): vscode.Disposable;
  onVisibilityChange(listener: (visible: boolean) => void): vscode.Disposable;
  onDispose(listener: () => void): vscode.Disposable;
}
export interface ChannelControllerDeps {
  panel: ChannelPort;
  /** The view state (settings, setup), as the Reels view gets it. */
  state(): ViewState;
  /** The channel's shorts, newest first. */
  entries(): ChannelEntry[];
  feed: StoryFeed;
  settings: SettingsPort;
  actions: ViewActions;
  layout: { setFullscreen(on: boolean): Promise<boolean> };
}
interface Subscription {
  dispose(): unknown;
}
export class ChannelController implements vscode.Disposable {
  private readonly subscriptions: Subscription[] = [];
  constructor(private readonly deps: ChannelControllerDeps) {
    const { panel, feed, settings, layout } = deps;
    this.subscriptions.push(
      panel.onMessage((message) => void this.receive(message)),
      panel.onVisibilityChange((visible) => {
        if (visible) void this.postEntries();
      }),
      panel.onDispose(() => void layout.setFullscreen(false)),
      feed.onChange(() => void this.postEntries()),
      feed.onReady(() => void this.postEntries()),
      settings.onChange(() => void this.postState().then(() => this.postEntries())),
    );
  }
  /** Opens the channel page, or reveals it. */
  open(): void {
    this.deps.panel.open();
  }
  /** Posts the current entries when the page is ready. */
  async postEntries(): Promise<void> {
    if (!this.deps.panel.isReady) return;
    await this.deps.panel.post({ type: "channel", entries: this.deps.entries() });
  }
  dispose(): void {
    for (const subscription of this.subscriptions) subscription.dispose();
    this.subscriptions.length = 0;
  }
  private async postState(): Promise<void> {
    if (!this.deps.panel.isReady) return;
    await this.deps.panel.post({ type: "state", state: this.deps.state() });
  }
  private async receive(message: WebviewMessage): Promise<void> {
    if (await handleViewMessage(message, this.deps.feed, this.deps.actions, "channel")) return;
    switch (message.type) {
      case "ready":
        await this.postState();
        await this.postEntries();
        return;
      case "fullscreen": {
        const fullscreen = await this.deps.layout.setFullscreen(message.on);
        await this.deps.panel.post({ type: "layout", fullscreen });
        return;
      }
    }
  }
}
