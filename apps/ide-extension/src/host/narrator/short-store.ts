// Shorts on disk, one JSON file per story, so a short is never paid for
// twice. From v0.3 a file holds a v2 record (`StoredShort`: the storyboard
// with a card snapshot, its code scene and folder), which every window can
// play; a v0.2 file holds a bare storyboard and still loads. Reads pass the
// guards, and a record whose texts change under secret redaction is dropped
// (`stored-redaction.ts`); writes are atomic (tmp + rename). `take` and
// `restore` back the channel's Delete and Undo: they touch only this folder.
import { mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { safeSessionId } from "../../shared/episode";
import { isStoredShort, type StoredShort } from "../../shared/stored-short";
import { isStoryboard, type FallbackReason, type Storyboard } from "../../shared/storyboard";
import { isCleanRecord } from "./stored-redaction";
/** Most short files kept; free template boards are removed first, then the oldest. */
export const MAX_STORED_SHORTS = 300;
const SUFFIX = ".json";
/** Template reasons that involve no AI run, so the board costs nothing to write again. */
const FREE_REASONS: readonly (FallbackReason | null)[] = [null, "no-ai", "restricted"];
/** A parsed file: a v2 record, a v0.2 storyboard, or nothing usable. */
type Parsed = { record: StoredShort | null; board: Storyboard } | null;
function parseText(text: string): Parsed {
  try {
    const value: unknown = JSON.parse(text);
    if (isStoredShort(value)) return { record: value, board: value.storyboard };
    return isStoryboard(value) ? { record: null, board: value } : null;
  } catch {
    return null;
  }
}
function readFile(path: string): Parsed {
  try {
    return parseText(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}
/** The record of `parsed` when it passes the second redaction pass, else null. */
const cleanRecord = (parsed: Parsed): StoredShort | null =>
  parsed !== null && parsed.record !== null && isCleanRecord(parsed.record) ? parsed.record : null;
/** True for a template board written without an AI run, or a file that is not a valid short. */
function isFree(path: string): boolean {
  const parsed = readFile(path);
  return parsed === null || (parsed.board.source === "template" && FREE_REASONS.includes(parsed.board.fallbackReason));
}
export class ShortStore {
  constructor(private readonly dir: string) {}
  private fileOf(storyId: string): string {
    return join(this.dir, `${safeSessionId(storyId)}${SUFFIX}`);
  }
  private read(storyId: string): Parsed {
    const parsed = readFile(this.fileOf(storyId));
    return parsed !== null && parsed.board.storyId === storyId ? parsed : null;
  }
  private readAll(): NonNullable<Parsed>[] {
    let names: string[];
    try {
      names = readdirSync(this.dir).filter((name) => name.endsWith(SUFFIX));
    } catch {
      return [];
    }
    return names.map((name) => readFile(join(this.dir, name))).filter((parsed): parsed is NonNullable<Parsed> => parsed !== null);
  }
  /** The stored storyboard of `storyId` (v0.2 file or clean v2 record), or null when absent or invalid. */
  get(storyId: string): Storyboard | null {
    const parsed = this.read(storyId);
    if (parsed === null || (parsed.record !== null && cleanRecord(parsed) === null)) return null;
    return parsed.board;
  }
  /** The v2 record of `storyId`, or null (also for a v0.2 file). */
  snapshot(storyId: string): StoredShort | null {
    return cleanRecord(this.read(storyId));
  }
  /** Every valid v2 record, in no particular order. */
  snapshots(): StoredShort[] {
    return this.readAll().flatMap((parsed) => {
      const record = cleanRecord(parsed);
      return record === null ? [] : [record];
    });
  }
  /** Every valid stored storyboard of both formats, in no particular order. */
  all(): Storyboard[] {
    return this.readAll().map(({ board }) => board);
  }
  /**
   * Removes the file of `storyId` and returns its text, for Undo; null when
   * there is no short of that story or it could not be removed.
   */
  take(storyId: string): string | null {
    const file = this.fileOf(storyId);
    try {
      const text = readFileSync(file, "utf8");
      if (parseText(text)?.board.storyId !== storyId) return null;
      unlinkSync(file);
      return text;
    } catch {
      return null;
    }
  }
  /** Writes back a text `take` returned; false when it is not a short of `storyId` or the write failed. */
  restore(storyId: string, text: string): boolean {
    if (parseText(text)?.board.storyId !== storyId) return false;
    const file = this.fileOf(storyId);
    try {
      mkdirSync(this.dir, { recursive: true });
      writeFileSync(`${file}.tmp`, text, "utf8");
      renameSync(`${file}.tmp`, file);
      return true;
    } catch {
      return false;
    }
  }
  /** Stores `record`, replacing the story's previous file; false when the write failed. */
  put(record: StoredShort): boolean {
    const file = this.fileOf(record.storyboard.storyId);
    try {
      mkdirSync(this.dir, { recursive: true });
      writeFileSync(`${file}.tmp`, JSON.stringify(record), "utf8");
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
