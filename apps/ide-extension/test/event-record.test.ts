import { describe, expect, it } from "vitest";
import { parsePayload, toEpisodeEvent } from "../src/recorder/event-record";
describe("toEpisodeEvent", () => {
  it("redacts the prompt before it is stored", () => {
    const event = toEpisodeEvent("UserPromptSubmit", "workspace", { session_id: "s1", prompt: "set API_KEY=abc123" }, 7, "t");
    expect(event.prompt).toContain("[REDACTED]");
    expect(event.prompt).not.toContain("abc123");
    expect(JSON.stringify(event)).not.toContain("abc123");
    expect(event).toMatchObject({ v: 1, at: 7, trigger: "UserPromptSubmit", scope: "workspace", sessionId: "s1", tree: "t" });
  });
  it("fails closed when redaction fails", () => {
    const prompt = "-----BEGIN RSA PRIVATE KEY-----\nMIIEsecret";
    const event = toEpisodeEvent("UserPromptSubmit", "workspace", { prompt }, 1, null);
    expect(event.prompt).toBeNull();
    expect(event.promptRedactionFailed).toBe(true);
    expect(JSON.stringify(event)).not.toContain("MIIEsecret");
  });
  it("keeps tool name and file path but never tool input or response", () => {
    const payload = {
      session_id: "s1",
      tool_name: "fsWrite",
      tool_input: { text: "secret body" },
      tool_response: "secret result",
      file_path: "src/a.ts",
    };
    const event = toEpisodeEvent("PostToolUse", "global", payload, 1, undefined);
    expect(event).toEqual({ v: 1, at: 1, trigger: "PostToolUse", scope: "global", sessionId: "s1", toolName: "fsWrite", filePath: "src/a.ts" });
    expect(JSON.stringify(event)).not.toContain("secret");
  });
  it("falls back to KIRO_SESSION_ID, then to unknown", () => {
    expect(toEpisodeEvent("Stop", "workspace", {}, 1, null, { KIRO_SESSION_ID: "env-s" }).sessionId).toBe("env-s");
    expect(toEpisodeEvent("Stop", "workspace", { session_id: "" }, 1, null, {}).sessionId).toBe("unknown");
    expect(toEpisodeEvent("Stop", "workspace", { session_id: 5 }, 1, null).sessionId).toBe("unknown");
  });
});
describe("parsePayload", () => {
  it("returns an object for JSON objects and {} otherwise", () => {
    expect(parsePayload('{"a":1}')).toEqual({ a: 1 });
    for (const text of ["", "nope", "[1]", "null", "3"]) expect(parsePayload(text)).toEqual({});
  });
});
