// StreamWatcher with a temp home (never the real ~/.kiro), the vscode stub's
// file watcher events and the node:fs fallback.
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_STREAM_EVENTS, StreamWatcher } from "../src/host/stream-watcher";
import { streamDir } from "../src/recorder/stream-store";
import type { StreamEvent } from "../src/shared/stream";
import { Uri, fileWatchers, resetStub } from "./vscode-stub";

const HOUR = 60 * 60 * 1000;
const NOW = Date.now();
const TOKEN = "ghp_0123456789abcdefghijklmnopqrstuvwxyzAB";
let home: string;
let watcher: StreamWatcher;
let changes: number;
const event = (at: number, sessionId = "s1", extra: Partial<StreamEvent> = {}): StreamEvent => ({
  v: 1,
  at,
  trigger: "PostToolUse",
  sessionId,
  cwd: "/work/proj",
  ...extra,
});
const lines = (...events: StreamEvent[]): string => events.map((e) => `${JSON.stringify(e)}\n`).join("");
function streamFile(name: string, text: string, ageMs = 0): string {
  const path = join(streamDir(home), name);
  writeFileSync(path, text);
  const time = (NOW - ageMs) / 1000;
  utimesSync(path, time, time);
  return path;
}
beforeEach(() => {
  resetStub();
  home = realpathSync.native(mkdtempSync(join(tmpdir(), "ks-stream-")));
  watcher = new StreamWatcher(home, () => NOW);
  changes = 0;
  watcher.onChange(() => changes++);
});
afterEach(() => {
  watcher.dispose();
  rmSync(home, { recursive: true, force: true });
});

describe("StreamWatcher", () => {
  it("stays disabled and writes nothing without the stream folder", () => {
    expect(watcher.enabled()).toBe(false);
    expect(watcher.start()).toBe(false);
    expect(fileWatchers).toHaveLength(0);
    expect(existsSync(join(home, ".kiro"))).toBe(false);
  });

  it("prunes, loads the last day's backlog and starts once", () => {
    mkdirSync(streamDir(home), { recursive: true });
    streamFile("a.jsonl", lines(event(NOW - 3000, "a"), event(NOW - 1000, "a", { trigger: "Stop" })));
    streamFile("b.jsonl", lines(event(NOW - 2000, "b", { prompt: `key ${TOKEN}` })), HOUR);
    const stale = streamFile("c.jsonl", lines(event(NOW - 2 * 24 * HOUR, "c")), 2 * 24 * HOUR);
    const expired = streamFile("d.jsonl", lines(event(1, "d")), 8 * 24 * HOUR);
    expect(watcher.enabled()).toBe(true);
    expect(watcher.start()).toBe(true);
    expect(watcher.start()).toBe(false);
    expect(existsSync(expired)).toBe(false);
    expect(existsSync(stale)).toBe(true);
    expect(changes).toBe(1);
    const ui = watcher.events();
    expect(ui.map((e) => [e.sessionId, e.at])).toEqual([
      ["a", NOW - 3000],
      ["b", NOW - 2000],
      ["a", NOW - 1000],
    ]);
    expect(ui.every((e) => e.folder === "proj")).toBe(true);
    expect(JSON.stringify(ui)).not.toContain(TOKEN);
    // Each raw event is redacted once; later calls reuse its UI form.
    expect(watcher.events().every((e, i) => e === ui[i])).toBe(true);
    expect(watcher.findStop("a", NOW - 1000)?.cwd).toBe("/work/proj");
    expect(watcher.findStop("a", NOW - 3000)).toBeUndefined();
  });

  it("reads appended lines once, from either watch source", async () => {
    mkdirSync(streamDir(home), { recursive: true });
    const path = streamFile("s1.jsonl", lines(event(NOW - 10)));
    const stale = streamFile("old.jsonl", lines(event(NOW - 3 * 24 * HOUR, "old")), 3 * 24 * HOUR);
    watcher.start();
    appendFileSync(path, lines(event(NOW + 1)));
    appendFileSync(stale, lines(event(NOW + 2, "old")));
    fileWatchers[0]?.changed.fire(Uri.file(path));
    fileWatchers[0]?.changed.fire(Uri.file(stale));
    fileWatchers[0]?.created.fire(Uri.file(path));
    await vi.waitFor(() => expect(watcher.events()).toHaveLength(3));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(watcher.events().map((e) => e.at)).toEqual([NOW - 10, NOW + 1, NOW + 2]);
  });

  it("keeps at most the newest 300 events", () => {
    mkdirSync(streamDir(home), { recursive: true });
    const many = Array.from({ length: MAX_STREAM_EVENTS + 20 }, (_, i) => event(NOW - 1000 + i));
    streamFile("s1.jsonl", lines(...many));
    watcher.start();
    const at = watcher.events().map((e) => e.at);
    expect(at).toHaveLength(MAX_STREAM_EVENTS);
    expect(at[0]).toBe(NOW - 1000 + 20);
  });
});
