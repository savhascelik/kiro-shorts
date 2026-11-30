import { REDACTION_MASK } from "@kiro-shorts/core-parser";
import { describe, expect, it } from "vitest";
import { redactStreamEventForUi } from "../src/host/redact-stream";
import { isUiStreamEvent, type StreamEvent } from "../src/shared/stream";

const TOKEN = "ghp_0123456789abcdefghijklmnopqrstuvwxyzAB";
const base: StreamEvent = { v: 1, at: 10, trigger: "UserPromptSubmit", sessionId: "s1", cwd: "C:\\work\\kiro-shorts" };

describe("redactStreamEventForUi", () => {
  it("keeps the folder name only and passes the plain fields", () => {
    const ui = redactStreamEventForUi({ ...base, toolName: "fs_write", episodeId: "10-s1", promptRedactionFailed: true });
    expect(ui).toEqual({ at: 10, trigger: "UserPromptSubmit", sessionId: "s1", folder: "kiro-shorts", toolName: "fs_write" });
    expect(isUiStreamEvent(ui)).toBe(true);
    expect(redactStreamEventForUi({ ...base, cwd: "/home/u/proj/" })?.folder).toBe("proj");
  });

  it("re-redacts the prompt and the file path", () => {
    const ui = redactStreamEventForUi({ ...base, prompt: `use ${TOKEN} please`, filePath: `src/${TOKEN}.ts` });
    const json = JSON.stringify(ui);
    expect(json).not.toContain(TOKEN);
    expect(ui?.prompt).toContain(REDACTION_MASK);
    expect(ui?.filePath).toContain(REDACTION_MASK);
  });

  it("keeps a null prompt null and omits absent fields", () => {
    const ui = redactStreamEventForUi({ ...base, prompt: null });
    expect(ui).toEqual({ at: 10, trigger: "UserPromptSubmit", sessionId: "s1", folder: "kiro-shorts", prompt: null });
    expect(Object.keys(redactStreamEventForUi(base) ?? {})).not.toContain("prompt");
  });

  it("never shows a secret in the folder name", () => {
    const ui = redactStreamEventForUi({ ...base, cwd: `/tmp/${TOKEN}` });
    expect(JSON.stringify(ui)).not.toContain(TOKEN);
  });
});
