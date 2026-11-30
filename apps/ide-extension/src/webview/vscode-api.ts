// Typed bridge to the extension host. `acquireVsCodeApi` may be called only
// once per webview, so the handle is memoized. Host messages that fail
// `isHostMessage` are dropped.
import { isHostMessage, type HostMessage, type WebviewMessage } from "../shared/messages";
interface VsCodeApi {
  postMessage(message: unknown): void;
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
