// The deterministic template narrator: writes a short from the digest alone
// when Kiro CLI is not used, missing, signed out or fails. Same input, same
// storyboard. Lines are written in the narration language (template-phrases.ts),
// each beat a variant picked by the story id, at most 110 characters each.
// The prompt-derived title is shown on screen but never spoken: prompts can
// be in any language, not necessarily the narration language. Pure, no Node
// imports.
import type { Persona } from "@kiro-shorts/core-parser";
import type { NarrationLanguage } from "../../shared/settings";
import {
  MAX_TITLE_CHARS,
  type Beat,
  type FallbackReason,
  type Mood,
  type Storyboard,
} from "../../shared/storyboard";
import type { Story } from "../story/group-stories";
import { FALLBACK_TITLE, titleOf as cardTitle } from "../story/story-card";
import { fileWords } from "../story/story-text";
import type { StoryDigest } from "./story-digest";
import { TEMPLATE_LINE_CHARS, personaLinesFor, phrasesFor, type StoryFacts, type TemplatePhrases } from "./template-phrases";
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
/** The card title of `story`, made speakable-safe for the screen. */
function titleOf(story: Story): string {
  const title = speakableText(cardTitle(story)).slice(0, MAX_TITLE_CHARS).trim();
  return title === "" ? FALLBACK_TITLE : title;
}
/** The variant of `variants` that story `id` uses for `beat`. */
function variant<T>(variants: readonly T[], id: string, beat: string): T | undefined {
  return variants[pick(`${id}#${beat}`, variants.length)];
}
/** `head` then `tail` when both fit in one line, else `head` alone. */
function joinFit(head: string, tail: string): string {
  const both = [head, tail].filter((part) => part !== "").join(" ");
  return both.length <= TEMPLATE_LINE_CHARS ? both : head.slice(0, TEMPLATE_LINE_CHARS);
}
/** `text` cut at a word boundary to at most `max` characters. */
function cutWords(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const space = head.lastIndexOf(" ");
  return space > 0 ? head.slice(0, space) : head;
}
/**
 * The changed file a reviewer should open first: the one with the most
 * changed lines, code before docs. Null when the digest names no file.
 */
export function keyFile(digest: StoryDigest): string | null {
  const size = (file: StoryDigest["files"][number]): number => file.added + file.removed;
  const isDoc = (path: string): boolean => /\.(md|txt)$/i.test(path);
  const code = digest.files.filter((file) => !isDoc(file.path));
  const pool = code.length > 0 ? code : digest.files;
  const best = [...pool].sort((a, b) => size(b) - size(a) || a.path.localeCompare(b.path))[0];
  return best === undefined ? null : best.path;
}
/** Failing tests first, then where to look, then the tests passing, then the closer if it fits. */
function resultLine(say: TemplatePhrases, digest: StoryDigest, id: string, closer: string): string {
  const parts: string[] = [];
  if (digest.tests.failed > 0) parts.push(say.failed(digest.tests.failed));
  const path = keyFile(digest);
  const words = path === null ? "" : cutWords(speakableText(fileWords(path)), 40);
  parts.push(words === "" ? say.reviewDiff : (variant(say.review, id, "review")?.(words) ?? say.reviewDiff));
  if (digest.tests.failed === 0 && digest.tests.passed > 0) parts.push(say.passed);
  return joinFit(parts.join(" "), closer);
}
/** The template storyboard of `story`, written because of `reason`. */
export function templateStoryboard(
  story: Story,
  digest: StoryDigest,
  ctx: TemplateContext,
  reason: FallbackReason,
): Storyboard {
  const id = ctx.storyId;
  const persona = personaOf(digest);
  const say = phrasesFor(ctx.language);
  const lines = personaLinesFor(ctx.language, persona);
  const opener = lines.openers[pick(id, lines.openers.length)] ?? "";
  const closer = lines.closers[pick(`${id}#closer`, lines.closers.length)] ?? "";
  const workflow = digest.kind === "workflow-run";
  const steps = story.members.filter(({ role }) => role === "step").length;
  const facts: StoryFacts = { workflow, count: workflow ? steps : digest.turns, files: digest.totals?.files ?? digest.files.length };
  const hook = variant(say.hook, id, "hook")?.(facts) ?? "";
  const beats: Beat[] = [
    { kind: "hook", narration: opener === "" ? hook : joinFit(opener, hook) },
    { kind: "work", narration: (variant(say.work, id, "work")?.(facts) ?? "").slice(0, TEMPLATE_LINE_CHARS) },
  ];
  const hunk = digest.hunks[0];
  if (hunk !== undefined) {
    const words = cutWords(speakableText(fileWords(hunk.path)), 40) || "changed";
    beats.push({ kind: "code", narration: (variant(say.code, id, "code")?.(words) ?? "").slice(0, TEMPLATE_LINE_CHARS) });
  }
  beats.push({ kind: "result", narration: resultLine(say, digest, id, closer) });
  const title = titleOf(story);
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
