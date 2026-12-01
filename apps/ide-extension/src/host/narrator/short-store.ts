// Storyboards on disk, one JSON file per story, so a short is never paid for
// twice. Reads pass the isStoryboard guard; writes are atomic (tmp + rename).
import { mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { safeSessionId } from "../../shared/episode";
import { isStoryboard, type Storyboard } from "../../shared/storyboard";
/** Most storyboard files kept; the oldest are removed first. */
export const MAX_STORED_SHORTS = 300;
const SUFFIX = ".json";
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
    this.prune();
    return true;
  }
  private prune(): void {
    try {
      const files = readdirSync(this.dir)
        .filter((name) => name.endsWith(SUFFIX))
        .map((name) => {
          const path = join(this.dir, name);
          return { path, mtime: statSync(path).mtimeMs };
        });
      if (files.length <= MAX_STORED_SHORTS) return;
      files.sort((a, b) => a.mtime - b.mtime || (a.path < b.path ? -1 : 1));
      for (const { path } of files.slice(0, files.length - MAX_STORED_SHORTS)) unlinkSync(path);
    } catch {
      // Pruning is best effort; the next put tries again.
    }
  }
}
