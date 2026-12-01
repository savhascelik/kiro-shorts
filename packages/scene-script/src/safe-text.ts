// The only text a scene script may put on screen: short labels and a
// headline of plain words. Letters of any script (Turkish and Spanish
// included), digits, spaces and . , ! ? ' - only, so no path, URL, code or
// markup can appear.
const SCENE_CHARS = /^[\p{L}\p{M}\p{N} .,!?'-]+$/u;
const WORD_CHAR = /[\p{L}\p{N}]/u;
/** Words that only appear in links. */
const LINK_WORDS = /https?|www\./i;
/** True when `text` is 1 to `max` characters of scene text with at least one letter or digit. */
export function isSceneText(text: unknown, max: number): text is string {
  if (typeof text !== "string" || text.length < 1 || text.length > max) return false;
  return SCENE_CHARS.test(text) && WORD_CHAR.test(text) && !LINK_WORDS.test(text) && text.trim() === text;
}
