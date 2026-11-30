// Typed bridge to the extension host. `acquireVsCodeApi` may be called only
// once per webview, so the handle is memoized. Host messages that fail
// `isHostMessage` are dropped.
import { isHostMessage, type HostMessage, type WebviewMessage } from "../shared/messages";
interface VsCodeApi {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): unknown;
}
declare function acquireVsCodeApi(): VsCodeApi;
let api: VsCodeApi | undefined;
function vscodeApi(): VsCodeApi {
  api ??= acquireVsCodeApi();
  return api;
}
/** Sends a message to the extension host. */
export function postToHost(message: WebviewMessage): void {
  vscodeApi().postMessage(message);
}
/** Calls `handler` for every valid host message; returns an unsubscribe function. */
export function onHostMessage(handler: (message: HostMessage) => void): () => void {
  const listener = (event: MessageEvent<unknown>): void => {
    if (isHostMessage(event.data)) handler(event.data);
  };
  window.addEventListener("message", listener);
  return () => window.removeEventListener("message", listener);
}
/** The webview state saved with `setState`, or undefined (unvalidated: check its shape). */
export function getState(): unknown {
  return vscodeApi().getState?.() ?? undefined;
}
/** Saves `state`; VS Code keeps it while the view is hidden and across reloads. */
export function setState(state: unknown): void {
  vscodeApi().setState?.(state);
}
