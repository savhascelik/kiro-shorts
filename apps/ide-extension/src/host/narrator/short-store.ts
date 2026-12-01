// Storyboards on disk, one JSON file per story, so a short is never paid for
// twice. Reads pass the isStoryboard guard; writes are atomic (tmp + rename).
import { mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { safeSessionId } from "../../shared/episode";
import { isStoryboard, type FallbackReason, type Storyboard } from "../../shared/storyboard";
/** Most storyboard files kept; free template boards are removed first, then the oldest. */
export const MAX_STORED_SHORTS = 300;
const SUFFIX = ".json";
/** Template reasons that involve no AI run, so the board costs nothing to write again. */
const FREE_REASONS: readonly (FallbackReason | null)[] = [null, "no-ai", "restricted"];
/** True for a template board written without an AI run, or a file that is not a valid board. */
function isFree(path: string): boolean {
  try {
    const value: unknown = JSON.parse(readFileSync(path, "utf8"));
    return !isStoryboard(value) || (value.source === "template" && FREE_REASONS.includes(value.fallbackReason));
  } catch {
    return true;
  }
}
export class ShortStore {
  constructor(private readonly dir: string) {}
  private fileOf(storyId: string): string {
    return join(this.dir, `${safeSessionId(storyId)}${SUFFIX}`);
  }
  /** The stored storyboard of `storyId`, or null when absent or invalid. */
  get(storyId: string): Storyboard | null {
    try {
      const value: unknown = JSON.parse(readFileSync(this.fileOf(storyId), "utf8"));
      return isStoryboard(value) && value.storyId === storyId ? value : null;
    } catch {
      return null;
    }
  }
  /** Every valid stored storyboard, in no particular order. */
  all(): Storyboard[] {
    let names: string[];
    try {
      names = readdirSync(this.dir).filter((name) => name.endsWith(SUFFIX));
    } catch {
      return [];
    }
    const boards: Storyboard[] = [];
    for (const name of names) {
      try {
        const value: unknown = JSON.parse(readFileSync(join(this.dir, name), "utf8"));
        if (isStoryboard(value)) boards.push(value);
      } catch {
        // An unreadable file is skipped, as `get` would.
      }
    }
    return boards;
  }
  /** Stores `storyboard`, replacing the story's previous one; false when the write failed. */
  put(storyboard: Storyboard): boolean {
    const file = this.fileOf(storyboard.storyId);
    try {
      mkdirSync(this.dir, { recursive: true });
      writeFileSync(`${file}.tmp`, JSON.stringify(storyboard), "utf8");
      renameSync(`${file}.tmp`, file);
    } catch {
      return false;
    }
    this.prune(file);
    return true;
  }
  /**
   * Keeps at most MAX_STORED_SHORTS files besides `kept`. Free boards (and
   * unreadable files) go first, oldest first, so a paid board is removed only
   * when nothing else is left to remove.
   */
  private prune(kept: string): void {
    try {
      const names = readdirSync(this.dir).filter((name) => name.endsWith(SUFFIX));
      if (names.length <= MAX_STORED_SHORTS) return;
      const files = names
        .map((name) => join(this.dir, name))
        .filter((path) => path !== kept)
        .map((path) => ({ path, free: isFree(path), mtime: statSync(path).mtimeMs }));
      files.sort((a, b) => Number(b.free) - Number(a.free) || a.mtime - b.mtime || (a.path < b.path ? -1 : 1));
      for (const { path } of files.slice(0, names.length - MAX_STORED_SHORTS)) unlinkSync(path);
    } catch {
      // Pruning is best effort; the next put tries again.
    }
  }
}
