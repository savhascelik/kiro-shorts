// Keeps installed recorder copies in step with the bundled recorder. A
// workspace copy is re-copied silently (the user set up that scope; the hook
// file is not touched). A differing global copy is offered once per extension
// version and copied only when the user picks "Update".
import * as vscode from "vscode";
import { recorderDiffers, refreshRecorder } from "../hooks/recorder-copy";
import { globalTarget, workspaceTarget } from "../hooks/install-target";
import type { RecordingContext } from "./recording-commands";
export const RECORDER_OFFER_KEY = "kiroShorts.recorderOffer";
const UPDATE = "Update";
const LATER = "Later";
const OFFER =
  "Kiro Shorts: the recorder used by all Kiro windows is from another version of this extension. Update it in ~/.kiro/kiro-shorts/?";
export async function refreshRecorders(
  rc: RecordingContext,
  folders: readonly string[],
  bundledPath: string,
  version: string,
): Promise<void> {
  for (const folder of folders) {
    const scriptPath = workspaceTarget(folder).scriptPath;
    if (!recorderDiffers(scriptPath, bundledPath)) continue;
    try {
      refreshRecorder(scriptPath, bundledPath);
    } catch {
      // The old copy keeps working; the next activation tries again.
    }
  }
  const globalScript = globalTarget(rc.homeDir).scriptPath;
  const state = rc.context.globalState;
  if (state.get(RECORDER_OFFER_KEY) === version || !recorderDiffers(globalScript, bundledPath)) return;
  await state.update(RECORDER_OFFER_KEY, version);
  const answer = await vscode.window.showInformationMessage(OFFER, UPDATE, LATER);
  if (answer !== UPDATE) return;
  try {
    refreshRecorder(globalScript, bundledPath);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    void vscode.window.showErrorMessage(`Kiro Shorts: recorder update failed: ${reason}`);
  }
}
