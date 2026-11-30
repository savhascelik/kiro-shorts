// Turns one hook call (trigger + STDIN payload) into an EpisodeEvent. Pure.
// The prompt is redacted here with core-parser `redactPrompt` before it is
// written anywhere; tool inputs and responses are never stored, only the tool
// name and the file path.
import { redactPrompt } from "@kiro-shorts/core-parser";
import type { EpisodeEvent, HookScope } from "../shared/episode";
export type Payload = Record<string, unknown>;
export type RecorderEnv = Record<string, string | undefined>;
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
  if (tree !== undefined) event.tree = tree;
  return event;
}
