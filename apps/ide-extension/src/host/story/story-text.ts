// Text helpers for story titles, step labels and file names. Pure, no Node
// imports. Prompts can be long briefs with absolute paths, so nothing here
// ever returns a raw absolute path.
const WINDOWS_PATH = /[A-Za-z]:\\[^\s"'<>|]+/g;
const POSIX_PATH = /(?<![\w.~])\/(?:[\w.@-]+\/)+[\w.@-]*/g;
const WORKTREE_PREFIX = /^\.worktrees\/[^/]+\//;
const LEADING_TAG = /^<(workflow_prompt|workflow_edit)>/;
/** Most characters of a story title. */
export const TITLE_CHARS = 60;
/** Most characters of a step label. */
export const STEP_LABEL_CHARS = 80;
function lastSegment(path: string): string {
  const parts = path.split(/[\\/]/).filter((part) => part !== "");
  return parts[parts.length - 1] ?? "";
}
/** `text` with every Windows or POSIX absolute path replaced by its last segment. */
export function stripPaths(text: string): string {
  return text.replace(WINDOWS_PATH, lastSegment).replace(POSIX_PATH, lastSegment);
}
/** Forward slashes, without a leading `.worktrees/<name>/`. */
export function displayPath(path: string): string {
  return path.replace(/\\/g, "/").replace(WORKTREE_PREFIX, "");
}
/** `prompt` without a leading `<workflow_prompt>`/`<workflow_edit>` tag and its closing tag. */
export function stripTags(prompt: string): string {
  const trimmed = prompt.trim();
  const match = LEADING_TAG.exec(trimmed);
  if (match === null) return trimmed;
  return trimmed.slice(match[0].length).replace(`</${match[1] ?? ""}>`, "").trim();
}
/** First non-empty line, cut after its first sentence. */
function firstSentence(text: string): string {
  const line = text.split(/\r?\n/).find((entry) => entry.trim() !== "") ?? "";
  const end = /[.!?](?=\s|$)/.exec(line);
  return end === null ? line : line.slice(0, end.index);
}
/** `text` cut at a word boundary to at most `max` chars, ending with "…" when cut. */
function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max - 1);
  const space = head.lastIndexOf(" ");
  const word = space > max / 2 ? head.slice(0, space) : head;
  return `${word.replace(/[\s,;:([{-]+$/, "")}…`;
}
function shortLine(text: string, max: number): string {
  const sentence = firstSentence(stripPaths(stripTags(text)));
  return cut(sentence.replace(/\s+/g, " ").trim(), max);
}
/** Title of a story from a prompt: first sentence or line, at most 60 chars. */
export function storyTitle(text: string): string {
  return shortLine(text, TITLE_CHARS);
}
/** Label of a workflow step from its prompt: first sentence or line, at most 80 chars. */
export function stepLabel(text: string): string {
  return shortLine(text, STEP_LABEL_CHARS);
}
/** Lower-case words of a file's base name: `src/storyGroup.ts` gives "story group". */
export function fileWords(path: string): string {
  const base = lastSegment(path);
  const dot = base.lastIndexOf(".");
  const stem = dot > 0 ? base.slice(0, dot) : base;
  return stem
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[-_.\s]+/)
    .filter((word) => word !== "")
    .map((word) => word.toLowerCase())
    .join(" ");
}
