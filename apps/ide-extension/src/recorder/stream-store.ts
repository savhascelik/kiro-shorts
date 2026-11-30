// File layout of the central stream: ~/.kiro/kiro-shorts/stream/<safeSessionId>.jsonl,
// one file per Kiro session, one JSON line per global hook call.
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { safeSessionId } from "../shared/episode";
import type { StreamEvent } from "../shared/stream";
export function streamDir(homeDir: string): string {
  return join(homeDir, ".kiro", "kiro-shorts", "stream");
}
export function streamFilePath(homeDir: string, sessionId: string): string {
  return join(streamDir(homeDir), `${safeSessionId(sessionId)}.jsonl`);
}
export function appendStreamEvent(homeDir: string, event: StreamEvent): void {
  mkdirSync(streamDir(homeDir), { recursive: true });
  appendFileSync(streamFilePath(homeDir, event.sessionId), `${JSON.stringify(event)}\n`, "utf8");
}
