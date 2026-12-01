// Applies the "Neural English voice" choice when the user presses Save on
// the setup screen (the consent). On: downloads the model once, with a
// cancellable progress notification, unless it is installed. Off: stops the
// runner and deletes the model folder. Returns an error message for the
// setup screen when the download failed or was cancelled, else null.
import * as vscode from "vscode";
import type { ModelStore } from "./model-store";
import { MODEL_BYTES } from "./model-spec";
export interface NeuralSetupDeps {
  store: Pick<ModelStore, "installed" | "install" | "remove">;
  /** Stops the runner and queued audio jobs. */
  stop(): void;
}
const MB = 1048576;
export function createNeuralSetup(deps: NeuralSetupDeps): (enabled: boolean) => Promise<string | null> {
  return async (enabled) => {
    if (!enabled) {
      deps.stop();
      deps.store.remove();
      return null;
    }
    if (deps.store.installed()) return null;
    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: `Kiro Shorts: downloading the neural English voice (${Math.round(MODEL_BYTES / MB)} MB, once)`,
          cancellable: true,
        },
        async (progress, token) => {
          const abort = new AbortController();
          token.onCancellationRequested(() => abort.abort());
          let reported = 0;
          await deps.store.install({
            signal: abort.signal,
            onProgress: (received, total) => {
              const percent = Math.floor((received / total) * 100);
              if (percent > reported) {
                progress.report({ increment: percent - reported, message: `${percent}%` });
                reported = percent;
              }
            },
          });
        },
      );
      return null;
    } catch (error) {
      const reason = error instanceof Error && error.name === "AbortError" ? "the download was cancelled" : String(error instanceof Error ? error.message : error);
      return `The neural voice stays off: ${reason}`;
    }
  };
}
