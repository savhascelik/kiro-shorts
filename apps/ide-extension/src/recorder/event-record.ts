// Turns one hook call (trigger + STDIN payload) into an EpisodeEvent. Pure.
// The prompt is redacted here with core-parser `redactPrompt` before it is
// written anywhere; tool inputs and responses are never stored, only the tool
// name, the file path and the pass/fail outcome of a test command.
import { redactPrompt } from "@kiro-shorts/core-parser";
import type { EpisodeEvent, HookScope } from "../shared/episode";
export type Payload = Record<string, unknown>;
export type RecorderEnv = Record<string, string | undefined>;
/** A shell command that runs a test suite. */
export const TEST_COMMAND =
  /\b(vitest|jest|pytest|mocha|playwright test|cargo test|go test|dotnet test|mvn test|gradle test|(?:pnpm|npm|yarn|bun)(?:\s+-r)?(?:\s+--filter\s+\S+)?(?:\s+run)?\s+test)\b/i;
/** The shell tool response ends with this line (seen in the hook probe log). */
const EXIT_CODE = /Exit Code:\s*(-?\d+)$/;
/** "pass"/"fail" for a test command with a known exit code, else undefined. */
export function testOutcome(payload: Payload): "pass" | "fail" | undefined {
  const input = payload.tool_input;
  if (typeof input !== "object" || input === null || Array.isArray(input)) return undefined;
  const command = (input as Payload).command;
  if (typeof command !== "string" || !TEST_COMMAND.test(command)) return undefined;
  const response = payload.tool_response;
  if (typeof response !== "string") return undefined;
  const match = EXIT_CODE.exec(response.trimEnd());
  if (match === null) return undefined;
  return Number(match[1]) === 0 ? "pass" : "fail";
}
/** The STDIN text as a JSON object, or {} when it is empty or not an object. */
export function parsePayload(text: string): Payload {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Payload) : {};
  } catch {
    return {};
  }
}
function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}
/** session_id from the payload, else KIRO_SESSION_ID, else "unknown". */
export function resolveSessionId(payload: Payload, env: RecorderEnv): string {
  return nonEmptyString(payload.session_id) ?? nonEmptyString(env.KIRO_SESSION_ID) ?? "unknown";
}
export function toEpisodeEvent(
  trigger: string,
  scope: HookScope,
  payload: Payload,
  at: number,
  tree: string | null | undefined,
  env: RecorderEnv = {},
): EpisodeEvent {
  const event: EpisodeEvent = { v: 1, at, trigger, scope, sessionId: resolveSessionId(payload, env) };
  if (typeof payload.prompt === "string") {
    const redacted = redactPrompt(payload.prompt);
    if (redacted.ok) {
      event.prompt = redacted.text;
    } else {
      event.prompt = null;
      event.promptRedactionFailed = true;
    }
  }
  const toolName = nonEmptyString(payload.tool_name);
  if (toolName !== undefined) event.toolName = toolName;
  const filePath = nonEmptyString(payload.file_path);
  if (filePath !== undefined) event.filePath = filePath;
  const test = testOutcome(payload);
  if (test !== undefined) event.test = test;
  if (tree !== undefined) event.tree = tree;
  return event;
}
