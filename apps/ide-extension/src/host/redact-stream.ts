// Second redaction pass before a stream event reaches the webview. Stream
// files are plain JSON in the home folder, so the host never trusts them.
// Pure; returns a new object or null when the event must be dropped.
import { redactPrompt, redactSecrets } from "@kiro-shorts/core-parser";
import type { StreamEvent, UiStreamEvent } from "../shared/stream";
export type { UiStreamEvent } from "../shared/stream";
/** Last non-empty segment of a POSIX or Windows path. */
function lastSegment(path: string): string {
  const segments = path.split(/[\\/]/).filter((segment) => segment !== "");
  return segments[segments.length - 1] ?? "";
}
/**
 * `event` for the UI: the prompt re-redacted (null when redaction fails),
 * `cwd` reduced to the folder name of its redacted form (the event is
 * dropped when that fails), and `filePath` redacted (dropped on failure).
 */
export function redactStreamEventForUi(event: StreamEvent): UiStreamEvent | null {
  const cwd = redactSecrets(event.cwd);
  if (!cwd.ok) return null;
  const out: UiStreamEvent = {
    at: event.at,
    trigger: event.trigger,
    sessionId: event.sessionId,
    folder: lastSegment(cwd.text),
  };
  if (event.prompt !== undefined) {
    if (event.prompt === null) out.prompt = null;
    else {
      const prompt = redactPrompt(event.prompt);
      out.prompt = prompt.ok ? prompt.text : null;
    }
  }
  if (event.toolName !== undefined) out.toolName = event.toolName;
  if (event.filePath !== undefined) {
    const filePath = redactSecrets(event.filePath);
    if (filePath.ok) out.filePath = filePath.text;
  }
  return out;
}
