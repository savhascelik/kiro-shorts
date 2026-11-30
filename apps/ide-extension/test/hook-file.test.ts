import { describe, expect, it } from "vitest";
import {
  GLOBAL_DESCRIPTION,
  HOOK_FILE_NAME,
  WORKSPACE_DESCRIPTION,
  RECORDER_TRIGGERS,
  buildHookFile,
  globalCommand,
  workspaceCommand,
} from "../src/hooks/hook-file";
describe("hook file", () => {
  it("is a v1 hook file with one command hook per trigger", () => {
    expect(HOOK_FILE_NAME).toBe("kiro-shorts-episodes.json");
    const file = JSON.parse(JSON.stringify(buildHookFile(workspaceCommand))) as ReturnType<typeof buildHookFile>;
    expect(file.version).toBe("v1");
    expect(file.hooks.map((hook) => hook.trigger)).toEqual([
      "UserPromptSubmit",
      "PostToolUse",
      "PostFileCreate",
      "PostFileSave",
      "PostFileDelete",
      "PostTaskExec",
      "Stop",
    ]);
    for (const hook of file.hooks) {
      expect(hook.trigger).toMatch(/^[A-Z][A-Za-z]+$/);
      expect(hook.name).toBe(`Kiro Shorts: ${hook.trigger}`);
      expect(hook.timeout).toBe(15);
      expect(hook.description).toMatch(/prints nothing and always exits 0/);
      expect(hook.action).toEqual({ type: "command", command: `node .kiro/scripts/kiro-shorts-recorder.mjs ${hook.trigger}` });
    }
    expect(RECORDER_TRIGGERS).toHaveLength(7);
    expect(file.hooks[0]?.description).toBe(WORKSPACE_DESCRIPTION);
  });
  it("names both write locations in the global description", () => {
    const file = buildHookFile((trigger) => globalCommand("/h/r.mjs", trigger), GLOBAL_DESCRIPTION);
    for (const hook of file.hooks) {
      expect(hook.description).toBe(GLOBAL_DESCRIPTION);
      expect(hook.description).toContain(".kiro/episodes/");
      expect(hook.description).toContain("~/.kiro/kiro-shorts/stream/");
      expect(hook.description).toMatch(/prints nothing and always exits 0/);
    }
  });
  it("quotes the global script path and uses forward slashes", () => {
    expect(globalCommand("C:\\Users\\Jane Doe\\.kiro\\kiro-shorts\\recorder.mjs", "Stop")).toBe(
      'node "C:/Users/Jane Doe/.kiro/kiro-shorts/recorder.mjs" Stop --scope global',
    );
    expect(globalCommand("/home/jane/.kiro/kiro-shorts/recorder.mjs", "PostToolUse")).toBe(
      'node "/home/jane/.kiro/kiro-shorts/recorder.mjs" PostToolUse --scope global',
    );
  });
});
