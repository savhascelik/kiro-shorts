// The channel page: one webview panel in the editor area. `open` reveals the
// panel where it is when it exists, else creates it at the channel location. Same port shape as the Reels view:
// posts only after `ready`, and incoming messages that fail
// `isWebviewMessage` are dropped.
import * as vscode from "vscode";
import { isWebviewMessage, type HostMessage, type WebviewMessage } from "../../shared/messages";
import type { ChannelLocation } from "../../shared/settings";
import { renderWebview, webviewRootOf } from "../reels-view";
export const CHANNEL_PANEL_TYPE = "kiroShorts.channel";
export const CHANNEL_PANEL_TITLE = "Kiro Shorts Channel";
type MessageListener = (message: WebviewMessage) => void;
type VisibilityListener = (visible: boolean) => void;
export class ChannelPanel implements vscode.Disposable {
  private readonly messageListeners = new Set<MessageListener>();
  private readonly visibilityListeners = new Set<VisibilityListener>();
  private readonly disposeListeners = new Set<() => void>();
  private panelSubscriptions: vscode.Disposable[] = [];
  private panel: vscode.WebviewPanel | undefined;
  private ready = false;
  constructor(private readonly extensionUri: vscode.Uri) {}
  /**
   * Reveals the channel panel where it is, else creates it: as a tab of the
   * active editor group (`editor`) or beside the active editor (`beside`).
   */
  open(location: ChannelLocation = "editor"): void {
    if (this.panel !== undefined) {
      this.panel.reveal();
      return;
    }
    const webviewRoot = webviewRootOf(this.extensionUri);
    const column = location === "beside" ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active;
    const panel = vscode.window.createWebviewPanel(CHANNEL_PANEL_TYPE, CHANNEL_PANEL_TITLE, column, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [webviewRoot],
    });
    this.panel = panel;
    this.ready = false;
    renderWebview(panel.webview, webviewRoot, "channel");
    this.panelSubscriptions = [
      panel.webview.onDidReceiveMessage((message: unknown) => this.receive(message)),
      panel.onDidChangeViewState(() => this.emitVisibility(panel.visible)),
      panel.onDidDispose(() => {
        if (this.panel !== panel) return;
        this.release();
        this.emitVisibility(false);
        for (const listener of [...this.disposeListeners]) listener();
      }),
    ];
  }
  /** True while the panel exists and is shown. */
  get isVisible(): boolean {
    return this.panel?.visible ?? false;
  }
  /** True once the current webview has posted `ready`. */
  get isReady(): boolean {
    return this.ready;
  }
  /** Sends a message to the page; false when it was not delivered. */
  async post(message: HostMessage): Promise<boolean> {
    const panel = this.panel;
    if (panel === undefined || !this.ready) return false;
    try {
      return await panel.webview.postMessage(message);
    } catch {
      return false;
    }
  }
  onMessage(listener: MessageListener): vscode.Disposable {
    this.messageListeners.add(listener);
    return new vscode.Disposable(() => this.messageListeners.delete(listener));
  }
  onVisibilityChange(listener: VisibilityListener): vscode.Disposable {
    this.visibilityListeners.add(listener);
    return new vscode.Disposable(() => this.visibilityListeners.delete(listener));
  }
  /** Calls `listener` when the user closes the panel. */
  onDispose(listener: () => void): vscode.Disposable {
    this.disposeListeners.add(listener);
    return new vscode.Disposable(() => this.disposeListeners.delete(listener));
  }
  dispose(): void {
    const panel = this.panel;
    this.release();
    panel?.dispose();
    this.messageListeners.clear();
    this.visibilityListeners.clear();
    this.disposeListeners.clear();
  }
  private release(): void {
    for (const subscription of this.panelSubscriptions) subscription.dispose();
    this.panelSubscriptions = [];
    this.panel = undefined;
    this.ready = false;
  }
  private emitVisibility(visible: boolean): void {
    for (const listener of [...this.visibilityListeners]) listener(visible);
  }
  private receive(message: unknown): void {
    if (!isWebviewMessage(message)) return;
    if (message.type === "ready") this.ready = true;
    for (const listener of [...this.messageListeners]) listener(message);
  }
}
