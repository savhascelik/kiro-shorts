// The deterministic template narrator: writes a short from the digest alone
// when Kiro CLI is not used, missing, signed out or fails. Same input, same
// storyboard. Pure, no Node imports.
import type { Persona } from "@kiro-shorts/core-parser";
import type { NarrationLanguage } from "../../shared/settings";
import {
  MAX_NARRATION_CHARS,
  MAX_TITLE_CHARS,
  type Beat,
  type FallbackReason,
  type Mood,
  type Storyboard,
} from "../../shared/storyboard";
import type { Story } from "../story/group-stories";
import { FALLBACK_TITLE } from "../story/story-card";
import { fileWords, storyTitle } from "../story/story-text";
import type { StoryDigest } from "./story-digest";
import { TEMPLATE_LINES, pick } from "./template-lines";
export interface TemplateContext {
  storyId: string;
  memberIds: readonly string[];
  language: NarrationLanguage;
}
/** `text` without URLs, symbols and redaction markers, whitespace collapsed. */
export function speakableText(text: string): string {
  return text
    .replace(/https?:\S*/g, " ")
    .replace(/\[REDACTED\]/g, " ")
    .replace(/=>/g, " ")
    .replace(/[`{}<>\\/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function personaOf(digest: StoryDigest): Persona {
  if (digest.tests.failed > 0) return "crypt-keeper";
  const docsOnly = digest.files.length > 0 && digest.files.every((file) => file.path.toLowerCase().endsWith(".md"));
  return docsOnly ? "ghost" : "mad-scientist";
}
function moodOf(digest: StoryDigest): Mood {
  const { passed, failed } = digest.tests;
  if (failed > passed) return "eerie";
  if (passed > 0) return "triumphant";
  return digest.kind === "workflow-run" ? "playful" : "calm";
}
const count = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;
const asSentence = (text: string): string => (/[.!?…]$/.test(text) ? text : `${text}.`);
function titleOf(digest: StoryDigest): string {
  const title = speakableText(storyTitle(digest.ask)).slice(0, MAX_TITLE_CHARS).trim();
  return title === "" ? FALLBACK_TITLE : title;
}
/** `opener` and the title as one line, the title cut first to fit. */
function hookLine(opener: string, title: string): string {
  const room = MAX_NARRATION_CHARS - opener.length - 2;
  const fitted = title.length + 1 > room ? `${title.slice(0, Math.max(0, room - 1)).trim()}…` : asSentence(title);
  return `${opener} ${fitted}`.slice(0, MAX_NARRATION_CHARS);
}
function workLine(story: Story, digest: StoryDigest, files: number): string {
  const steps = story.members.filter(({ role }) => role === "step").length;
  const who = digest.kind === "workflow-run" ? count(steps, "workflow step") : count(digest.turns, "prompt");
  return `${who} changed ${count(files, "file")}.`;
}
function resultLine(digest: StoryDigest, added: number, removed: number, closer: string): string {
  const parts = [`${count(added, "line")} in, ${removed} out.`];
  if (digest.tests.failed > 0) parts.push(`${count(digest.tests.failed, "test run")} failed.`);
  else if (digest.tests.passed > 0) parts.push("The tests passed.");
  const withCloser = [...parts, closer].join(" ");
  return withCloser.length <= MAX_NARRATION_CHARS ? withCloser : parts.join(" ");
}
/** The template storyboard of `story`, written because of `reason`. */
export function templateStoryboard(
  story: Story,
  digest: StoryDigest,
  ctx: TemplateContext,
  reason: FallbackReason,
): Storyboard {
  const persona = personaOf(digest);
  const lines = TEMPLATE_LINES[persona];
  const opener = lines.openers[pick(ctx.storyId, lines.openers.length)] ?? "";
  const closer = lines.closers[pick(`${ctx.storyId}#closer`, lines.closers.length)] ?? "";
  const title = titleOf(digest);
  const files = digest.totals?.files ?? digest.files.length;
  const added = digest.totals?.added ?? digest.files.reduce((sum, file) => sum + file.added, 0);
  const removed = digest.totals?.removed ?? digest.files.reduce((sum, file) => sum + file.removed, 0);
  const beats: Beat[] = [
    { kind: "hook", narration: hookLine(opener, title) },
    { kind: "work", narration: workLine(story, digest, files) },
  ];
  const hunk = digest.hunks[0];
  if (hunk !== undefined) {
    const words = speakableText(fileWords(hunk.path)) || "changed";
    beats.push({ kind: "code", narration: `The key moment is in the ${words} file.`.slice(0, MAX_NARRATION_CHARS) });
  }
  beats.push({ kind: "result", narration: resultLine(digest, added, removed, closer) });
  return {
    v: 1,
    storyId: ctx.storyId,
    memberIds: [...ctx.memberIds],
    source: "template",
    model: null,
    title,
    language: ctx.language,
    persona,
    mood: moodOf(digest),
    beats,
    codeMoment: hunk === undefined ? null : 0,
    fallbackReason: reason,
  };
}
