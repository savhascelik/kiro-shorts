// The deterministic template narrator: writes a short from the digest alone
// when Kiro CLI is not used, missing, signed out or fails. Same input, same
// storyboard. Lines are written in the narration language (template-i18n.ts).
// The prompt-derived title is shown on screen but never spoken: prompts can
// be in any language, not necessarily the narration language. Pure, no Node
// imports.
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
import { personaLinesFor, phrasesFor, type TemplatePhrases } from "./template-i18n";
import { pick } from "./template-lines";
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
function titleOf(digest: StoryDigest): string {
  const title = speakableText(storyTitle(digest.ask)).slice(0, MAX_TITLE_CHARS).trim();
  return title === "" ? FALLBACK_TITLE : title;
}
/** `opener` and who did the work, without any prompt text. */
function hookLine(say: TemplatePhrases, opener: string, digest: StoryDigest): string {
  return `${opener} ${say.who(digest.kind === "workflow-run")}`.slice(0, MAX_NARRATION_CHARS);
}
function workLine(say: TemplatePhrases, story: Story, digest: StoryDigest, files: number): string {
  const workflow = digest.kind === "workflow-run";
  const steps = story.members.filter(({ role }) => role === "step").length;
  return say.work(workflow, workflow ? steps : digest.turns, files);
}
function resultLine(say: TemplatePhrases, digest: StoryDigest, added: number, removed: number, closer: string): string {
  const parts = [say.lines(added, removed)];
  if (digest.tests.failed > 0) parts.push(say.failed(digest.tests.failed));
  else if (digest.tests.passed > 0) parts.push(say.passed);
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
  const say = phrasesFor(ctx.language);
  const lines = personaLinesFor(ctx.language, persona);
  const opener = lines.openers[pick(ctx.storyId, lines.openers.length)] ?? "";
  const closer = lines.closers[pick(`${ctx.storyId}#closer`, lines.closers.length)] ?? "";
  const title = titleOf(digest);
  const files = digest.totals?.files ?? digest.files.length;
  const added = digest.totals?.added ?? digest.files.reduce((sum, file) => sum + file.added, 0);
  const removed = digest.totals?.removed ?? digest.files.reduce((sum, file) => sum + file.removed, 0);
  const beats: Beat[] = [
    { kind: "hook", narration: hookLine(say, opener, digest) },
    { kind: "work", narration: workLine(say, story, digest, files) },
  ];
  const hunk = digest.hunks[0];
  if (hunk !== undefined) {
    const words = speakableText(fileWords(hunk.path)) || "changed";
    beats.push({ kind: "code", narration: say.code(words).slice(0, MAX_NARRATION_CHARS) });
  }
  beats.push({ kind: "result", narration: resultLine(say, digest, added, removed, closer) });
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
