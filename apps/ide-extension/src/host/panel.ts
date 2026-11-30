// The Kiro Shorts webview panel beside the editor. One panel at a time.
// Incoming messages that fail `isWebviewMessage` are dropped.
import { randomBytes } from "node:crypto";
import * as vscode from "vscode";
import { isWebviewMessage, type HostMessage, type WebviewMessage } from "../shared/messages";
import { buildWebviewHtml } from "./webview-html";
export const PANEL_VIEW_TYPE = "kiroShorts.panel";
export const PANEL_TITLE = "Kiro Shorts";
type Listener = (message: WebviewMessage) => void;
export class KiroShortsPanel {
  private static current: KiroShortsPanel | undefined;
  private readonly listeners = new Set<Listener>();
  private readonly disposeListeners = new Set<() => void>();
  private readonly subscriptions: vscode.Disposable[] = [];
  private ready = false;
  private disposed = false;
  /** The open panel, if any. */
  static currentPanel(): KiroShortsPanel | undefined {
    return KiroShortsPanel.current;
  }
  /** Reveals the open panel or creates a new one; `created` tells which. */
  static createOrShow(extensionUri: vscode.Uri): { panel: KiroShortsPanel; created: boolean } {
    const open = KiroShortsPanel.current;
    if (open !== undefined) {
      open.panel.reveal(vscode.ViewColumn.Beside);
      return { panel: open, created: false };
    }
    const webviewRoot = vscode.Uri.joinPath(extensionUri, "dist", "webview");
    const panel = vscode.window.createWebviewPanel(PANEL_VIEW_TYPE, PANEL_TITLE, vscode.ViewColumn.Beside, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [webviewRoot],
    });
    KiroShortsPanel.current = new KiroShortsPanel(panel, webviewRoot);
    return { panel: KiroShortsPanel.current, created: true };
  }
  private constructor(
    private readonly panel: vscode.WebviewPanel,
    webviewRoot: vscode.Uri,
  ) {
    const webview = panel.webview;
    webview.html = buildWebviewHtml({
      cspSource: webview.cspSource,
      nonce: randomBytes(16).toString("base64"),
      scriptUri: webview.asWebviewUri(vscode.Uri.joinPath(webviewRoot, "webview.js")).toString(),
    });
    this.subscriptions.push(
      webview.onDidReceiveMessage((message: unknown) => this.receive(message)),
      panel.onDidDispose(() => this.dispose()),
    );
  }
  /** True once the webview has posted `ready`. */
  get isReady(): boolean {
    return this.ready;
  }
  /** Sends a message to the webview; false when it was not delivered. */
  async post(message: HostMessage): Promise<boolean> {
    if (this.disposed) return false;
    try {
      return await this.panel.webview.postMessage(message);
    } catch {
      return false;
    }
  }
  /** Listens to valid webview messages until the returned disposable is disposed. */
  onMessage(listener: Listener): vscode.Disposable {
    this.listeners.add(listener);
    return new vscode.Disposable(() => this.listeners.delete(listener));
  }
  /** Runs `listener` once when the panel closes. */
  onDispose(listener: () => void): vscode.Disposable {
    this.disposeListeners.add(listener);
    return new vscode.Disposable(() => this.disposeListeners.delete(listener));
  }
  /** Resolves true on `ready`, false on timeout or when the panel closes. */
  waitForReady(timeoutMs = 10_000): Promise<boolean> {
    if (this.ready) return Promise.resolve(true);
    if (this.disposed) return Promise.resolve(false);
    return new Promise((resolve) => {
      const finish = (value: boolean): void => {
        clearTimeout(timer);
        onReady.dispose();
        onClose.dispose();
        resolve(value);
      };
      const timer = setTimeout(() => finish(false), timeoutMs);
      const onReady = this.onMessage((message) => {
        if (message.type === "ready") finish(true);
      });
      const onClose = this.onDispose(() => finish(false));
    });
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (KiroShortsPanel.current === this) KiroShortsPanel.current = undefined;
    for (const listener of [...this.disposeListeners]) listener();
    this.disposeListeners.clear();
    this.listeners.clear();
    for (const subscription of this.subscriptions) subscription.dispose();
    this.panel.dispose();
  }
  private receive(message: unknown): void {
    if (!isWebviewMessage(message)) return;
    if (message.type === "ready") this.ready = true;
    for (const listener of [...this.listeners]) listener(message);
  }
}
