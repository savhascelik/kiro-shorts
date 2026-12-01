import { describe, expect, it } from "vitest";
import { TEST_COMMAND, parsePayload, testOutcome, toEpisodeEvent } from "../src/recorder/event-record";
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
describe("testOutcome", () => {
  const shell = (command: unknown, response: unknown) => ({
    session_id: "s1",
    tool_name: "executePwsh",
    tool_input: { command },
    tool_response: response,
  });
  it("records a passing and a failing test run without storing payload text", () => {
    const pass = toEpisodeEvent("PostToolUse", "workspace", shell("pnpm --filter @kiro-shorts/ide-extension test", "Tests 12 passed secret-out\nExit Code: 0"), 1, undefined);
    expect(pass).toEqual({ v: 1, at: 1, trigger: "PostToolUse", scope: "workspace", sessionId: "s1", toolName: "executePwsh", test: "pass" });
    const fail = toEpisodeEvent("PostToolUse", "workspace", shell("npx vitest run story", "FAIL secret-out\nExit Code: 1\n"), 2, undefined);
    expect(fail.test).toBe("fail");
    expect(JSON.stringify([pass, fail])).not.toContain("secret");
    expect(JSON.stringify([pass, fail])).not.toContain("vitest");
  });
  it("ignores other commands, missing exit codes and non-string payloads", () => {
    expect(testOutcome(shell("Get-Content -Encoding UTF8 a.ts", "x\nExit Code: 0"))).toBeUndefined();
    expect(testOutcome(shell("pnpm test", "still running"))).toBeUndefined();
    expect(testOutcome(shell("pnpm test", { exit: 0 }))).toBeUndefined();
    expect(testOutcome(shell(["pnpm", "test"], "Exit Code: 0"))).toBeUndefined();
    expect(testOutcome({ tool_input: "pnpm test", tool_response: "Exit Code: 0" })).toBeUndefined();
    expect(testOutcome(shell("cargo test", "Exit Code: -1"))).toBe("fail");
    expect(toEpisodeEvent("PostToolUse", "workspace", shell("git status", "Exit Code: 0"), 1, undefined).test).toBeUndefined();
  });
  it("matches the usual test runners", () => {
    for (const command of ["vitest run", "pnpm -r run test", "npm test", "yarn run test", "pytest -q", "go test ./...", "dotnet test"]) {
      expect(TEST_COMMAND.test(command)).toBe(true);
    }
    for (const command of ["pnpm build", "git log --grep test", "Select-String latest"]) expect(TEST_COMMAND.test(command)).toBe(false);
  });
});
describe("parsePayload", () => {
  it("returns an object for JSON objects and {} otherwise", () => {
    expect(parsePayload('{"a":1}')).toEqual({ a: 1 });
    for (const text of ["", "nope", "[1]", "null", "3"]) expect(parsePayload(text)).toEqual({});
  });
});
