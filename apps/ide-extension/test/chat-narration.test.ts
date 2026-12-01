// ChatNarration with real Shorts over an in-memory store and real reply files
// in a temp folder: the clipboard and messages come from the vscode stub, and
// nothing reaches Kiro chat.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  adoptedText,
  CHAT_INVALID_TEXT,
  CHAT_RESTRICTED_TEXT,
  CHAT_UNKNOWN_TEXT,
  ChatNarration,
  copiedText,
  expiredText,
  readBounded,
} from "../src/host/chat/chat-narration";
import { CHAT_REQUEST_TTL_MS, ChatRequests } from "../src/host/chat/chat-requests";
import { Shorts } from "../src/host/shorts";
import { titleOf } from "../src/host/story/story-card";
import type { KnownStory } from "../src/host/story/story-engine";
import { ensureEpisodesDir } from "../src/recorder/episode-store";
import type { HostMessage } from "../src/shared/messages";
import { DEFAULT_SETTINGS } from "../src/shared/settings";
import type { StoredShort } from "../src/shared/stored-short";
import { AI_REPLY } from "./fixtures/story-diff";
import { CHANGES, STATS, sessionStory } from "./fixtures/narrator-story";
import { FOLDER } from "./fixtures/stored-short";
import { clipboardWrites, resetStub, shownMessages, shownWarnings, workspace } from "./vscode-stub";
let base: string;
let known: KnownStory;
let records: Map<string, StoredShort>;
let posts: HostMessage[];
let chat: ChatNarration;
let requests: ChatRequests;
let clock: number;
const hidden = new Set<string>();
function shortsOf(stories: () => KnownStory[]): Shorts {
  return new Shorts({
    story: (id) => stories().find((entry) => entry.story.id === id),
    store: {
      get: (id) => records.get(id)?.storyboard ?? null,
      snapshot: (id) => records.get(id) ?? null,
      put: (record) => (records.set(record.storyboard.storyId, record), true),
      all: () => [...records.values()].map((record) => record.storyboard),
    },
    narrator: { narrate: async () => Promise.reject(new Error("no narrator run in this test")) },
    settings: () => DEFAULT_SETTINGS,
    setupDone: () => true,
    setupDoneAt: () => 0,
    trusted: () => workspace.isTrusted,
    hidden: () => hidden,
    folder: () => FOLDER,
    now: () => 5000,
    post: async (message) => posts.push(message),
  });
}
const listAll = (dir: string): string[] => readdirSync(dir, { recursive: true, encoding: "utf8" });
beforeEach(() => {
  resetStub();
  base = mkdtempSync(join(tmpdir(), "ks-chat-narration-"));
  const story = { ...sessionStory("Make the narrator voice a little warmer."), root: base };
  known = { story, memberIds: story.members.map(({ episode }) => episode.id), stats: STATS, changes: CHANGES, worthy: true, complete: true };
  records = new Map();
  posts = [];
  clock = 1000;
  requests = new ChatRequests({
    roots: () => [base],
    token: () => "0123456789abcdef",
    now: () => clock,
    timer: () => ({ dispose: () => undefined }),
    readFile: readBounded,
    exists: existsSync,
    remove: (path) => rmSync(path, { force: true }),
    ensureDir: (root) => void mkdirSync(join(ensureEpisodesDir(root), "narrations"), { recursive: true }),
  });
  chat = new ChatNarration({ shorts: shortsOf(() => [known]), settings: () => DEFAULT_SETTINGS, requests });
});
afterEach(() => {
  chat.dispose();
  rmSync(base, { recursive: true, force: true });
});
const relPath = ".kiro/episodes/narrations/0123456789abcdef.json";
describe("ChatNarration", () => {
  it("copies a chat prompt with only the relative reply path, then stores Kiro chat's short", async () => {
    await chat.narrateInChat(known.story.id);
    expect(clipboardWrites).toHaveLength(1);
    const prompt = clipboardWrites[0] ?? "";
    expect(prompt.startsWith("<kiro_shorts_narration>")).toBe(true);
    expect(prompt).toContain(relPath);
    expect(prompt).not.toContain(base);
    expect(prompt).not.toMatch(/[A-Za-z]:\\/);
    expect(shownMessages).toEqual([copiedText(relPath)]);
    expect(posts).toEqual([]);
    const file = join(base, relPath);
    writeFileSync(file, AI_REPLY);
    requests.poll();
    await vi.waitFor(() => expect(shownMessages).toHaveLength(2));
    expect(shownMessages[1]).toBe(adoptedText(titleOf(known.story)));
    expect(existsSync(file)).toBe(false);
    const record = records.get(known.story.id);
    expect(record?.storyboard).toMatchObject({ source: "ai", model: "kiro-chat", memberIds: known.memberIds });
    expect(record?.card.narrator).toBe("ai");
    expect(record?.script).toBeNull();
    const short = posts.find((message) => message.type === "short");
    expect(short).toMatchObject({ storyId: known.story.id, short: { storyboard: { source: "ai", model: "kiro-chat" } } });
  });
  it("warns and changes nothing when the reply is not usable", async () => {
    await chat.narrateInChat(known.story.id);
    writeFileSync(join(base, relPath), AI_REPLY.replace("Two files changed", "Two files in src/a.ts changed"));
    requests.poll();
    await vi.waitFor(() => expect(shownWarnings).toEqual([CHAT_INVALID_TEXT]));
    expect([records.size, posts.length, existsSync(join(base, relPath))]).toEqual([0, 0, false]);
  });
  it("warns once with the story title when the request expires without a reply", async () => {
    await chat.narrateInChat(known.story.id);
    clock += CHAT_REQUEST_TTL_MS;
    requests.poll();
    requests.poll();
    const text = expiredText(titleOf(known.story));
    await vi.waitFor(() => expect(shownWarnings).toEqual([text]));
    expect(text).toBe(`The Kiro chat request for "${titleOf(known.story)}" expired after 30 minutes, so the short was not changed.`);
    expect([records.size, posts.length]).toEqual([0, 0]);
  });
  it("writes nothing in Restricted Mode or for a story this window does not know", async () => {
    workspace.isTrusted = false;
    await chat.narrateInChat(known.story.id);
    expect(clipboardWrites).toEqual([]);
    expect(listAll(base)).toEqual([]);
    expect(shownWarnings).toEqual([CHAT_RESTRICTED_TEXT]);
    workspace.isTrusted = true;
    await chat.narrateInChat("unknown-story");
    expect(clipboardWrites).toEqual([]);
    expect(listAll(base)).toEqual([]);
    expect(shownWarnings).toEqual([CHAT_RESTRICTED_TEXT, CHAT_UNKNOWN_TEXT]);
  });
  it("reads at most one byte past the cap", () => {
    const file = join(base, "big.json");
    writeFileSync(file, "x".repeat(100));
    expect(readBounded(file, 10).byteLength).toBe(11);
    expect(readFileSync(file, "utf8")).toHaveLength(100);
    expect(readBounded(file, 200).byteLength).toBe(100);
  });
});
