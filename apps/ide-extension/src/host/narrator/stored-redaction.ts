// Second redaction pass over a short record read from the global cache. The
// record was built from redacted content, but the cache is plain JSON on
// disk that any window (or anything else) can write, so the host checks it
// again before it reaches a webview. A record passes only when secret
// redaction succeeds and leaves every text in it unchanged. Pure.
import { redactSecrets } from "@kiro-shorts/core-parser";
import type { StoredShort } from "../../shared/stored-short";
/** True when redaction succeeds and changes nothing in `text`. */
function isClean(text: string): boolean {
  const result = redactSecrets(text);
  return result.ok && result.text === text;
}
/** The texts of `record` that a webview shows: titles, narration, paths and code lines. */
function textsOf(record: StoredShort): string[] {
  const { storyboard, card, file, scene } = record;
  const texts = [storyboard.title, ...storyboard.beats.map((beat) => beat.narration), card.title];
  texts.push(...card.files.map((entry) => entry.path));
  if (file !== null) texts.push(file.path);
  if (scene !== null) {
    for (const text of [scene.path, scene.title, scene.narration]) if (text !== undefined) texts.push(text);
    // Joined per step, so a multi-line block is checked as the redactor first saw it.
    for (const step of [scene.before, scene.after]) if (step !== undefined) texts.push(step.code.join("\n"));
  }
  return texts;
}
/** True when every shown text of `record` passes secret redaction unchanged. */
export function isCleanRecord(record: StoredShort): boolean {
  return textsOf(record).every(isClean);
}
