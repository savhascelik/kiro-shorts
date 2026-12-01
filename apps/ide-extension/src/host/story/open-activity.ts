// Last recorder activity of a workspace folder: the newest modification time
// of its open episode files. fs only; never throws.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
/** Newest mtime (ms) of `<root>/.kiro/episodes/open/*.jsonl`, or null when there is none. */
export function folderActiveAt(root: string): number | null {
  const dir = join(root, ".kiro", "episodes", "open");
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return null;
  }
  let newest: number | null = null;
  for (const name of names) {
    if (!name.endsWith(".jsonl")) continue;
    try {
      const stat = statSync(join(dir, name));
      if (stat.isFile() && (newest === null || stat.mtimeMs > newest)) newest = stat.mtimeMs;
    } catch {
      // A file closed between the listing and the stat.
    }
  }
  return newest;
}
