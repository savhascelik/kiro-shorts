import { existsSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { STREAM_MAX_AGE_MS, STREAM_MAX_FILES, pruneStream } from "../src/host/stream-retention";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 1);
let dir: string;
function file(name: string, ageMs: number): void {
  const path = join(dir, name);
  writeFileSync(path, "{}\n");
  const time = (NOW - ageMs) / 1000;
  utimesSync(path, time, time);
}
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ks-prune-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("pruneStream", () => {
  it("uses 7 days and 200 files by default", () => {
    expect(STREAM_MAX_AGE_MS).toBe(7 * DAY);
    expect(STREAM_MAX_FILES).toBe(200);
  });

  it("deletes stream files older than 7 days and keeps the rest", () => {
    file("old.jsonl", 8 * DAY);
    file("recent.jsonl", 6 * DAY);
    file("old-notes.txt", 30 * DAY);
    expect(pruneStream(dir, NOW)).toEqual(["old.jsonl"]);
    expect(readdirSync(dir).sort()).toEqual(["old-notes.txt", "recent.jsonl"]);
  });

  it("keeps only the newest files beyond the count limit", () => {
    for (let i = 0; i < 205; i++) file(`s${String(i).padStart(3, "0")}.jsonl`, i * 1000);
    const deleted = pruneStream(dir, NOW);
    expect(deleted.sort()).toEqual(["s200.jsonl", "s201.jsonl", "s202.jsonl", "s203.jsonl", "s204.jsonl"]);
    expect(readdirSync(dir)).toHaveLength(200);
    expect(existsSync(join(dir, "s000.jsonl"))).toBe(true);
  });

  it("honours custom limits and a missing folder", () => {
    file("a.jsonl", 3 * DAY);
    file("b.jsonl", 1 * DAY);
    file("c.jsonl", 0);
    expect(pruneStream(dir, NOW, { maxAgeMs: 2 * DAY, maxFiles: 1 }).sort()).toEqual(["a.jsonl", "b.jsonl"]);
    expect(pruneStream(join(dir, "missing"), NOW)).toEqual([]);
  });
});
