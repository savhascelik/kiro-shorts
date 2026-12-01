// "Narrate in Kiro chat" for users without Kiro CLI. The rail button copies a
// narrator prompt (the same redacted digest and reply rules as a CLI run) to
// the clipboard; the user pastes it into Kiro chat, which writes the JSON to
// a reply file that ChatRequests picks up. Nothing is sent to the chat by the
// extension, and nothing runs in Restricted Mode.
import { randomBytes } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readSync, rmSync } from "node:fs";
import { join } from "node:path";
import * as vscode from "vscode";
import { ensureEpisodesDir } from "../../recorder/episode-store";
import type { Settings } from "../../shared/settings";
import type { NarrationResult } from "../narrator/scene-scripts";
import type { NarratorJob } from "../short-view";
import { ChatRequests, type ChatOutcome } from "./chat-requests";
export const CHAT_RESTRICTED_TEXT = "Restricted Mode: Kiro Shorts does not prepare narrator prompts here.";
export const CHAT_UNKNOWN_TEXT = "This story is not part of this window, so it cannot be narrated in Kiro chat here.";
export const CHAT_INVALID_TEXT = "The Kiro chat reply was not usable, so the short was not changed.";
export const CHAT_CHANGED_TEXT = "The story changed after the prompt was copied, so the short was not changed.";
export function copiedText(relPath: string): string {
  return `Narrator prompt copied. Paste it into Kiro chat; the short updates when Kiro writes ${relPath}.`;
}
/** The warning for a request of the story titled `title` that expired without a reply. */
export function expiredText(title: string): string {
  return `The Kiro chat request for "${title}" expired after 30 minutes, so the short was not changed.`;
}
export function adoptedText(title: string): string {
  return `Kiro chat narrated the short of "${title}".`;
}
export interface ChatNarrationDeps {
  shorts: {
    chatJob(id: string): NarratorJob | undefined;
    adopt(storyId: string, memberIds: readonly string[], result: NarrationResult): Promise<boolean>;
  };
  /** The narration language and whether scenes are asked for (animated shorts). */
  settings(): Pick<Settings, "language" | "animated">;
  requests: ChatRequests;
}
/** Reads at most `maxBytes + 1` bytes of `path`. */
export function readBounded(path: string, maxBytes: number): Uint8Array {
  const fd = openSync(path, "r");
  try {
    const buffer = new Uint8Array(maxBytes + 1);
    let length = 0;
    while (length < buffer.length) {
      const read = readSync(fd, buffer, length, buffer.length - length, null);
      if (read === 0) break;
      length += read;
    }
    return buffer.subarray(0, length);
  } finally {
    closeSync(fd);
  }
}
/** ChatRequests over the real file system, random tokens, an unref'd interval and the workspace folders `roots` lists. */
export function createChatRequests(roots: () => readonly string[]): ChatRequests {
  return new ChatRequests({
    roots,
    token: () => randomBytes(8).toString("hex"),
    now: Date.now,
    timer: (callback, ms) => {
      const handle = setInterval(callback, ms);
      handle.unref?.();
      return { dispose: () => clearInterval(handle) };
    },
    readFile: readBounded,
    exists: existsSync,
    remove: (path) => rmSync(path, { force: true }),
    ensureDir: (root) => void mkdirSync(join(ensureEpisodesDir(root), "narrations"), { recursive: true }),
  });
}
export class ChatNarration implements vscode.Disposable {
  private readonly titles = new Map<string, string>();
  private readonly subscription: { dispose(): void };
  constructor(private readonly deps: ChatNarrationDeps) {
    this.subscription = deps.requests.onResult((storyId, memberIds, outcome) => void this.result(storyId, memberIds, outcome));
  }
  /** Copies a narrator prompt for story `id` and waits for Kiro chat's reply file. */
  async narrateInChat(id: string): Promise<void> {
    if (!vscode.workspace.isTrusted) {
      await vscode.window.showWarningMessage(CHAT_RESTRICTED_TEXT);
      return;
    }
    const job = this.deps.shorts.chatJob(id);
    if (job === undefined) {
      await vscode.window.showWarningMessage(CHAT_UNKNOWN_TEXT);
      return;
    }
    const { root, digest, ctx, facts } = job;
    const { language, animated } = this.deps.settings();
    const request = this.deps.requests.create({ root, digest, ...ctx, facts, language, animated });
    this.titles.set(id, job.title);
    await vscode.env.clipboard.writeText(request.prompt);
    await vscode.window.showInformationMessage(copiedText(request.relPath));
  }
  dispose(): void {
    this.subscription.dispose();
    this.deps.requests.dispose();
  }
  private async result(storyId: string, memberIds: readonly string[], outcome: ChatOutcome): Promise<void> {
    if (!outcome.ok) {
      const title = this.titles.get(storyId) ?? storyId;
      await vscode.window.showWarningMessage(outcome.expired ? expiredText(title) : CHAT_INVALID_TEXT);
      return;
    }
    const adopted = await this.deps.shorts.adopt(storyId, memberIds, { storyboard: outcome.storyboard, script: outcome.script });
    if (!adopted) {
      await vscode.window.showWarningMessage(CHAT_CHANGED_TEXT);
      return;
    }
    await vscode.window.showInformationMessage(adoptedText(this.titles.get(storyId) ?? outcome.storyboard.title));
  }
}
