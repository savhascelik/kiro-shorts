// A set of marked story ids in `<dir>/<file>`
// (`{ "v": 1, "ids": { "<storyId>": <markedAt ms> } }`): watched, starred and
// hidden shorts. The files live in global storage, so every window sees the
// same state; they are read again on every call. An unreadable file counts
// as empty; writes are atomic (tmp + rename) and keep the newest `max` ids.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
/** Most starred ids kept (also the most one `starred` message carries). */
export { MAX_STARRED } from "../../shared/channel";
/** Most hidden (deleted) ids kept; never pruned together with other marks. */
export const MAX_HIDDEN = 1000;
function isMarks(value: unknown): value is Record<string, number> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  return Object.values(value).every((at) => typeof at === "number" && Number.isFinite(at));
}
export class MarkStore {
  constructor(
    private readonly dir: string,
    private readonly name: string,
    private readonly max: number,
  ) {}
  private get file(): string {
    return join(this.dir, this.name);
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
  private write(marks: Map<string, number>): boolean {
    const kept = [...marks.entries()]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .slice(0, this.max);
    try {
      mkdirSync(this.dir, { recursive: true });
      writeFileSync(`${this.file}.tmp`, JSON.stringify({ v: 1, ids: Object.fromEntries(kept) }), "utf8");
      renameSync(`${this.file}.tmp`, this.file);
      return true;
    } catch {
      return false;
    }
  }
  /** Ids of the marked stories. */
  ids(): Set<string> {
    return new Set(this.read().keys());
  }
  /** Marks story `id` at `at` (ms); false when the write failed. */
  mark(id: string, at: number): boolean {
    const marks = this.read();
    marks.set(id, at);
    return this.write(marks);
  }
  /** Removes the mark of story `id`; true when it is not marked afterwards. */
  unmark(id: string): boolean {
    const marks = this.read();
    if (!marks.delete(id)) return true;
    return this.write(marks);
  }
}
