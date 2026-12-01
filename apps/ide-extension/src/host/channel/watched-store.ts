// Which shorts were watched to their end, in `<dir>/watched.json`
// (`{ "v": 1, "ids": { "<storyId>": <watchedAt ms> } }`). The file lives in
// global storage, so every window sees the same state; it is read again on
// every call. An unreadable file counts as empty; writes are atomic
// (tmp + rename) and keep the newest MAX_WATCHED ids.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
/** Most watched ids kept; the oldest marks go first. */
export const MAX_WATCHED = 300;
const FILE = "watched.json";
function isMarks(value: unknown): value is Record<string, number> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  return Object.values(value).every((at) => typeof at === "number" && Number.isFinite(at));
}
export class WatchedStore {
  constructor(private readonly dir: string) {}
  private get file(): string {
    return join(this.dir, FILE);
  }
  private read(): Map<string, number> {
    try {
      const value: unknown = JSON.parse(readFileSync(this.file, "utf8"));
      if (typeof value !== "object" || value === null) return new Map();
      const { v, ids } = value as { v?: unknown; ids?: unknown };
      return v === 1 && isMarks(ids) ? new Map(Object.entries(ids)) : new Map();
    } catch {
      return new Map();
    }
  }
  /** Ids of the watched stories. */
  ids(): Set<string> {
    return new Set(this.read().keys());
  }
  /** Marks story `id` watched at `at` (ms); false when the write failed. */
  mark(id: string, at: number): boolean {
    const marks = this.read();
    marks.set(id, at);
    const kept = [...marks.entries()]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .slice(0, MAX_WATCHED);
    try {
      mkdirSync(this.dir, { recursive: true });
      writeFileSync(`${this.file}.tmp`, JSON.stringify({ v: 1, ids: Object.fromEntries(kept) }), "utf8");
      renameSync(`${this.file}.tmp`, this.file);
      return true;
    } catch {
      return false;
    }
  }
}
