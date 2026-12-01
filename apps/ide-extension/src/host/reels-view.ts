// The "Reels" webview view in the Kiro Shorts Activity Bar container.
// Incoming messages that fail `isWebviewMessage` are dropped.
import { randomBytes } from "node:crypto";
import * as vscode from "vscode";
import { isWebviewMessage, type HostMessage, type WebviewMessage } from "../shared/messages";
import { buildWebviewHtml, type WebviewSurface } from "./webview-html";
export const REELS_VIEW_ID = "kiroShorts.reels";
/** `dist/webview` of the extension: the bundle, its chunks and the codicons. */
export function webviewRootOf(extensionUri: vscode.Uri): vscode.Uri {
  return vscode.Uri.joinPath(extensionUri, "dist", "webview");
}
/** Writes the HTML of `surface` with a fresh nonce into `webview`. */
export function renderWebview(webview: vscode.Webview, webviewRoot: vscode.Uri, surface: WebviewSurface): void {
  webview.html = buildWebviewHtml({
    cspSource: webview.cspSource,
    nonce: randomBytes(16).toString("base64"),
    scriptUri: webview.asWebviewUri(vscode.Uri.joinPath(webviewRoot, "webview.js")).toString(),
    styleUri: webview.asWebviewUri(vscode.Uri.joinPath(webviewRoot, "codicon.css")).toString(),
    surface,
  });
}
type MessageListener = (message: WebviewMessage) => void;
type VisibilityListener = (visible: boolean) => void;
export class ReelsViewProvider implements vscode.WebviewViewProvider, vscode.Disposable {
  private readonly messageListeners = new Set<MessageListener>();
  private readonly visibilityListeners = new Set<VisibilityListener>();
  private viewSubscriptions: vscode.Disposable[] = [];
  private view: vscode.WebviewView | undefined;
  private ready = false;
  private badge = 0;
  constructor(private readonly extensionUri: vscode.Uri) {}
  /** Shows `count` new shorts on the view's badge (0 clears it); kept for a view resolved later. */
  setBadge(count: number): void {
    this.badge = Math.max(0, count);
    this.applyBadge();
  }
  /** Registers the provider; the view keeps its state while hidden. */
  register(): vscode.Disposable {
    return vscode.window.registerWebviewViewProvider(REELS_VIEW_ID, this, {
      webviewOptions: { retainContextWhenHidden: true },
    });
  }
  resolveWebviewView(view: vscode.WebviewView): void {
    this.releaseView();
    this.view = view;
    this.ready = false;
    const webview = view.webview;
    const webviewRoot = webviewRootOf(this.extensionUri);
    webview.options = { enableScripts: true, localResourceRoots: [webviewRoot] };
    renderWebview(webview, webviewRoot, "feed");
    this.applyBadge();
    this.viewSubscriptions = [
      webview.onDidReceiveMessage((message: unknown) => this.receive(message)),
      view.onDidChangeVisibility(() => this.emitVisibility(view.visible)),
      view.onDidDispose(() => {
        if (this.view !== view) return;
        this.releaseView();
        this.emitVisibility(false);
      }),
    ];
    this.emitVisibility(view.visible);
  }
  /** True while the view is resolved and shown. */
  get isVisible(): boolean {
    return this.view?.visible ?? false;
  }
  /** True once the current webview has posted `ready`. */
  get isReady(): boolean {
    return this.ready;
  }
  /** Sends a message to the webview; false when it was not delivered. */
  async post(message: HostMessage): Promise<boolean> {
    const view = this.view;
    if (view === undefined || !this.ready) return false;
    try {
      return await view.webview.postMessage(message);
    } catch {
      return false;
    }
  }
  /** Listens to valid webview messages until the returned disposable is disposed. */
  onMessage(listener: MessageListener): vscode.Disposable {
    this.messageListeners.add(listener);
    return new vscode.Disposable(() => this.messageListeners.delete(listener));
  }
  /** Listens to the view being shown or hidden. */
  onVisibilityChange(listener: VisibilityListener): vscode.Disposable {
    this.visibilityListeners.add(listener);
    return new vscode.Disposable(() => this.visibilityListeners.delete(listener));
  }
  dispose(): void {
    this.releaseView();
    this.messageListeners.clear();
    this.visibilityListeners.clear();
  }
  private releaseView(): void {
    for (const subscription of this.viewSubscriptions) subscription.dispose();
    this.viewSubscriptions = [];
    this.view = undefined;
    this.ready = false;
  }
  private applyBadge(): void {
    const view = this.view;
    if (view === undefined) return;
    const count = this.badge;
    view.badge = count > 0 ? { value: count, tooltip: `${count} new short${count === 1 ? "" : "s"}` } : undefined;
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
