// "Narrate in Kiro chat" requests (decision 4). Each request gets an
// unguessable token; Kiro chat writes its JSON to
// <story folder>/.kiro/episodes/narrations/<token>.json. While a request is
// pending (at most 30 minutes) the folder is polled every 3 s; a reply file is
// read once (64 KiB cap), deleted, and checked exactly like a Kiro CLI reply
// (fail closed). Files of tokens that are not pending are never touched.
// No vscode import; tokens, time, the timer and the file system are injected.
import { join } from "node:path";
import type { NarrationLanguage } from "../../shared/settings";
import { buildNarratorPrompt } from "../narrator/narrator-prompt";
import { replyScript, type NarrationResult, type ScriptFacts } from "../narrator/scene-scripts";
import type { StoryDigest } from "../narrator/story-digest";
import { extractJson, validateAiReply } from "../narrator/storyboard-parse";
/** A pending request expires after this long. */
export const CHAT_REQUEST_TTL_MS = 1_800_000;
/** Poll interval while a request is pending. */
export const CHAT_POLL_MS = 3000;
/** A larger reply file is rejected. */
export const MAX_CHAT_REPLY_BYTES = 65536;
/** Model of a short that Kiro chat narrated. */
export const CHAT_MODEL = "kiro-chat";
/** Folder of the reply files, relative to the story folder. */
export const NARRATIONS_DIR = ".kiro/episodes/narrations";
const TOKEN = /^[0-9a-f]{16}$/;
export interface ChatRequestsDeps {
  /** 16 random lower-case hex characters. */
  token(): string;
  now(): number;
  /** Calls `callback` every `ms` until disposed. */
  timer(callback: () => void, ms: number): { dispose(): void };
  /** The file's bytes; may stop reading after `maxBytes + 1` bytes. */
  readFile(path: string, maxBytes: number): Uint8Array;
  exists(path: string): boolean;
  remove(path: string): void;
  /** Creates `<root>/.kiro/episodes/narrations/` (and the episodes `*` .gitignore). */
  ensureDir(root: string): void;
}
export interface ChatRequestInput {
  root: string;
  storyId: string;
  memberIds: readonly string[];
  hunkCount: number;
  language: NarrationLanguage;
  digest: StoryDigest;
  /** Ask for scenes too (animated shorts). */
  animated: boolean;
  /** Story facts that fill in invalid shots. */
  facts: ScriptFacts;
}
export interface ChatRequest {
  token: string;
  /** Workspace-relative reply path with forward slashes. */
  relPath: string;
  prompt: string;
}
export type ChatOutcome = ({ ok: true } & NarrationResult) | { ok: false };
export type ChatResultListener = (storyId: string, memberIds: readonly string[], outcome: ChatOutcome) => void;
interface Pending {
  input: ChatRequestInput;
  path: string;
  expiresAt: number;
}
export class ChatRequests {
  private readonly pending = new Map<string, Pending>();
  private readonly listeners = new Set<ChatResultListener>();
  private timer: { dispose(): void } | null = null;
  constructor(private readonly deps: ChatRequestsDeps) {}
  /** Registers a request and returns the prompt that asks Kiro chat for the reply file. */
  create(input: ChatRequestInput): ChatRequest {
    const token = this.deps.token();
    if (!TOKEN.test(token)) throw new Error("Kiro Shorts: invalid chat request token");
    this.deps.ensureDir(input.root);
    const relPath = `${NARRATIONS_DIR}/${token}.json`;
    const delivery = { kind: "file", path: relPath } as const;
    const prompt = buildNarratorPrompt(input.digest, input.language, { delivery, scenes: input.animated });
    const path = join(input.root, ...relPath.split("/"));
    const copy = { ...input, memberIds: [...input.memberIds], facts: { ...input.facts } };
    this.pending.set(token, { input: copy, path, expiresAt: this.deps.now() + CHAT_REQUEST_TTL_MS });
    this.timer ??= this.deps.timer(() => this.poll(), CHAT_POLL_MS);
    return { token, relPath, prompt };
  }
  /** Number of requests still waiting for a reply. */
  get size(): number {
    return this.pending.size;
  }
  /** Calls `listener` with every checked reply. */
  onResult(listener: ChatResultListener): { dispose(): void } {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  }
  /** Drops expired requests and adopts the reply files that appeared. */
  poll(): void {
    const now = this.deps.now();
    for (const [token, request] of [...this.pending]) {
      if (now >= request.expiresAt) {
        this.pending.delete(token);
        continue;
      }
      const outcome = this.read(request);
      if (outcome === null) continue;
      this.pending.delete(token);
      for (const listener of [...this.listeners]) listener(request.input.storyId, request.input.memberIds, outcome);
    }
    if (this.pending.size === 0) this.stop();
  }
  dispose(): void {
    this.pending.clear();
    this.listeners.clear();
    this.stop();
  }
  private stop(): void {
    this.timer?.dispose();
    this.timer = null;
  }
  /** The checked reply, or null while the file is missing or still empty. */
  private read(request: Pending): ChatOutcome | null {
    let bytes: Uint8Array;
    try {
      if (!this.deps.exists(request.path)) return null;
      bytes = this.deps.readFile(request.path, MAX_CHAT_REPLY_BYTES);
    } catch {
      return null;
    }
    // A file that was just created may get its content a moment later.
    if (bytes.byteLength === 0) return null;
    try {
      this.deps.remove(request.path);
    } catch {
      // The token is dropped either way, so the file is never read again.
    }
    if (bytes.byteLength > MAX_CHAT_REPLY_BYTES) return { ok: false };
    const { storyId, memberIds, hunkCount, language, animated, facts } = request.input;
    const text = new TextDecoder().decode(bytes);
    const reply = validateAiReply(extractJson(text), { storyId, memberIds, hunkCount, language, model: CHAT_MODEL });
    if (!reply.ok) return { ok: false };
    const script = replyScript(reply.storyboard, animated ? reply.shots : null, facts);
    return { ok: true, storyboard: reply.storyboard, script };
  }
}
