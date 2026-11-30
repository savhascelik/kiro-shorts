// Which scopes record right now, read from the hook files on disk. Node fs
// only (no vscode), so tests run against temp directories.
import { isInstalled } from "../hooks/install-recording";
import { globalTarget, workspaceTarget } from "../hooks/install-target";
import type { RecordingScope } from "../shared/view-state";
/** "workspace" when any of `folders` has our hook file; combined with the global hook file. */
export function recordingScope(folders: readonly string[], homeDir: string): RecordingScope {
  const workspace = folders.some((folder) => isInstalled(workspaceTarget(folder)));
  const global = isInstalled(globalTarget(homeDir));
  if (workspace && global) return "both";
  if (workspace) return "workspace";
  return global ? "global" : "off";
}
