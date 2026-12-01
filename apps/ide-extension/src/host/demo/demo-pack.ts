// The bundled demo pack (`showcase/demo-pack/` in the repository, `demo-pack/`
// in the .vsix):
//   manifest.json                  { v: 1, shorts: [{ storyId, file: "shorts/<storyId>.json" }] }
//   shorts/<storyId>.json          a StoredShort record
//   audio/<storyId>/<beat>.wav and <beat>.words.json   (the audio cache format)
// Reading is read-only and never touches the user's short cache. A missing or
// invalid pack loads as null; a single invalid short is skipped.
import { readFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { isStoredShort, type StoredShort } from "../../shared/stored-short";
import { readStoryAudio } from "../tts/audio-cache";
import type { StoryAudio } from "../../shared/neural-audio";
export interface DemoShort {
  record: StoredShort;
  /** The pre-generated neural audio, or null when the pack has none for this short. */
  audio: StoryAudio | null;
}
const SAFE_ID = /^[A-Za-z0-9._-]{1,120}$/;
function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}
/** `file` resolved inside `dir`, or null when it escapes the pack. */
function inside(dir: string, file: string): string | null {
  const root = resolve(dir);
  const path = resolve(root, file);
  return path.startsWith(root + sep) ? path : null;
}
/** The shorts of the pack in `dir` in manifest order, or null when the pack is missing or empty. */
export function loadDemoPack(dir: string): DemoShort[] | null {
  const manifest = readJson(join(dir, "manifest.json"));
  if (typeof manifest !== "object" || manifest === null) return null;
  const { v, shorts } = manifest as { v?: unknown; shorts?: unknown };
  if (v !== 1 || !Array.isArray(shorts)) return null;
  const loaded: DemoShort[] = [];
  for (const item of shorts as unknown[]) {
    const { storyId, file } = (typeof item === "object" && item !== null ? item : {}) as { storyId?: unknown; file?: unknown };
    if (typeof storyId !== "string" || !SAFE_ID.test(storyId) || typeof file !== "string") continue;
    const path = inside(dir, file);
    const record = path === null ? null : readJson(path);
    if (!isStoredShort(record) || record.storyboard.storyId !== storyId) continue;
    const audioDir = inside(dir, join("audio", storyId));
    const audio = audioDir === null ? null : readStoryAudio(audioDir, record.storyboard.beats.length, record.storyboard.persona);
    loaded.push({ record, audio });
  }
  return loaded.length === 0 ? null : loaded;
}
