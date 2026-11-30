// The Kiro hook file that runs the recorder on every episode-relevant trigger.
// Pure: builds the JSON object; install-recording.ts writes it.
export const HOOK_FILE_NAME = "kiro-shorts-episodes.json";
export const RECORDER_TRIGGERS = [
  "UserPromptSubmit",
  "PostToolUse",
  "PostFileCreate",
  "PostFileSave",
  "PostFileDelete",
  "PostTaskExec",
  "Stop",
] as const;
export type RecorderTrigger = (typeof RECORDER_TRIGGERS)[number];
export const HOOK_TIMEOUT_SECONDS = 15;
export interface HookEntry {
  name: string;
  description: string;
  trigger: RecorderTrigger;
  timeout: number;
  action: { type: "command"; command: string };
}
export interface HookFile {
  version: "v1";
  hooks: HookEntry[];
}
const DESCRIPTION =
  "Kiro Shorts episode recorder: writes this event to .kiro/episodes/ on this machine, prints nothing and always exits 0.";
export function buildHookFile(command: (trigger: RecorderTrigger) => string): HookFile {
  return {
    version: "v1",
    hooks: RECORDER_TRIGGERS.map((trigger) => ({
      name: `Kiro Shorts: ${trigger}`,
      description: DESCRIPTION,
      trigger,
      timeout: HOOK_TIMEOUT_SECONDS,
      action: { type: "command", command: command(trigger) },
    })),
  };
}
/** Relative command: Kiro runs workspace hooks in the workspace root. */
export function workspaceCommand(trigger: RecorderTrigger): string {
  return `node .kiro/scripts/kiro-shorts-recorder.mjs ${trigger}`;
}
/** Absolute, quoted, forward-slash path: global hooks run in any workspace. */
export function globalCommand(scriptPath: string, trigger: RecorderTrigger): string {
  return `node "${scriptPath.replace(/\\/g, "/")}" ${trigger} --scope global`;
}
