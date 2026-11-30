// Retention of the central stream, run by the host (never by the recorder,
// which must stay fast): stream files older than 7 days go first, then only
// the newest 200 are kept. Deletes only `*.jsonl` files in that folder.
import { readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
export const STREAM_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const STREAM_MAX_FILES = 200;
export interface RetentionOptions {
  maxAgeMs: number;
  maxFiles: number;
}
const DEFAULTS: RetentionOptions = { maxAgeMs: STREAM_MAX_AGE_MS, maxFiles: STREAM_MAX_FILES };
/** Deletes old and surplus stream files in `dir`; returns the deleted names. */
export function pruneStream(dir: string, now: number, options: RetentionOptions = DEFAULTS): string[] {
  let names: string[];
  try {
    names = readdirSync(dir).filter((name) => name.endsWith(".jsonl"));
  } catch {
    return [];
  }
  const files: { name: string; mtime: number }[] = [];
  for (const name of names) {
    try {
      const stat = statSync(join(dir, name));
      if (stat.isFile()) files.push({ name, mtime: stat.mtimeMs });
    } catch {
      // Gone already.
    }
  }
  const newestFirst = files.sort((a, b) => b.mtime - a.mtime || (a.name < b.name ? -1 : 1));
  const doomed = newestFirst.filter((file, index) => now - file.mtime > options.maxAgeMs || index >= options.maxFiles);
  const deleted: string[] = [];
  for (const file of doomed) {
    try {
      rmSync(join(dir, file.name), { force: true });
      deleted.push(file.name);
    } catch {
      // Locked file: the next activation tries again.
    }
  }
  return deleted;
}
