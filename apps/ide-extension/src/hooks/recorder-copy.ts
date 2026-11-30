// Detects and refreshes an installed recorder copy that differs from the
// bundled dist/recorder/recorder.mjs. Node fs only (no vscode).
import { copyFileSync, existsSync, readFileSync } from "node:fs";
/** True only when both files exist and their bytes differ; any error gives false. */
export function recorderDiffers(scriptPath: string, bundledPath: string): boolean {
  try {
    if (!existsSync(scriptPath) || !existsSync(bundledPath)) return false;
    return !readFileSync(scriptPath).equals(readFileSync(bundledPath));
  } catch {
    return false;
  }
}
export function refreshRecorder(scriptPath: string, bundledPath: string): void {
  copyFileSync(bundledPath, scriptPath);
}
