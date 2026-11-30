// Where each install scope puts the hook file and the recorder script. Pure.
import { join } from "node:path";
import type { HookScope } from "../shared/episode";
import { HOOK_FILE_NAME } from "./hook-file";
export interface InstallTarget {
  scope: HookScope;
  hookPath: string;
  scriptPath: string;
}
export function workspaceTarget(folderPath: string): InstallTarget {
  return {
    scope: "workspace",
    hookPath: join(folderPath, ".kiro", "hooks", HOOK_FILE_NAME),
    scriptPath: join(folderPath, ".kiro", "scripts", "kiro-shorts-recorder.mjs"),
  };
}
export function globalTarget(homeDir: string): InstallTarget {
  return {
    scope: "global",
    hookPath: join(homeDir, ".kiro", "hooks", HOOK_FILE_NAME),
    scriptPath: join(homeDir, ".kiro", "kiro-shorts", "recorder.mjs"),
  };
}
