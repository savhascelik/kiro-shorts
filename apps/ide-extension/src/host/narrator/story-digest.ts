// The small, redacted summary of a story that the narrator sees. Prompt text
// passes core-parser redaction and loses absolute paths; code comes from the
// already redacted story scenes. Pure, no Node imports.
import { redactPrompt } from "@kiro-shorts/core-parser";
import type { DiffStats, StoryFileStatus, StoryKind } from "../../shared/story";
import type { Story } from "../story/group-stories";
import { titlePrompts } from "../story/story-card";
import type { StoryChanges } from "../story/story-changes";
import { stepLabel, stripPaths, stripTags } from "../story/story-text";
import { turnKind } from "../story/turn-kind";
export const MAX_ASK_CHARS = 600;
export const MAX_DIGEST_STEPS = 8;
export const MAX_DIGEST_FILES = 12;
export const MAX_DIGEST_HUNKS = 3;
export const MAX_HUNK_LINES = 16;
export const MAX_HUNK_LINE_CHARS = 120;
/** Most characters of the digest as JSON. */
export const MAX_DIGEST_CHARS = 8000;
export interface DigestFile {
  path: string;
  status: StoryFileStatus;
  added: number;
  removed: number;
}
export interface DigestHunk {
  path: string;
  language: string;
  before: string[];
  after: string[];
}
export interface StoryDigest {
  kind: StoryKind;
  /** What the user asked for, redacted and without paths. */
  ask: string;
  /** Labels of the workflow steps. */
  steps: string[];
  /** Root and plain user turns. */
  turns: number;
  files: DigestFile[];
  totals: DiffStats | null;
  tests: { passed: number; failed: number };
  /** Key code moments; the narrator's codeMoment indexes this list. */
  hunks: DigestHunk[];
}
/** Redacted prompt text without paths, or null when redaction fails. */
function cleanPrompt(prompt: string): string | null {
  const redacted = redactPrompt(stripTags(prompt));
  return redacted.ok ? stripPaths(redacted.text) : null;
}
/** The user's root prompt, else the first user turn, else the workflow-start brief. */
function askOf(story: Story): string {
  const brief = story.members.find(({ episode }) => turnKind(episode.prompt) === "workflow-start")?.episode.prompt ?? null;
  for (const prompt of [...titlePrompts(story.members), brief]) {
    if (prompt === null) continue;
    const text = (cleanPrompt(prompt) ?? "").replace(/\s+/g, " ").trim();
    if (text !== "") return text.slice(0, MAX_ASK_CHARS);
  }
  return "";
}
function stepsOf(story: Story): string[] {
  const labels: string[] = [];
  for (const { episode, role } of story.members) {
    if (role !== "step" || episode.prompt === null) continue;
    const clean = cleanPrompt(episode.prompt);
    const label = clean === null ? "" : stepLabel(clean);
    if (label !== "") labels.push(label);
  }
  return labels.slice(0, MAX_DIGEST_STEPS);
}
const hunkLines = (code: readonly string[] | undefined): string[] =>
  (code ?? []).slice(0, MAX_HUNK_LINES).map((line) => stripPaths(line).slice(0, MAX_HUNK_LINE_CHARS));
/** Hunk i is `changes.scenes[i]` (all code scenes), so a codeMoment indexes both. */
function hunksOf(changes: StoryChanges): DigestHunk[] {
  return changes.scenes
    .slice(0, MAX_DIGEST_HUNKS)
    .map((scene) => ({
      path: scene.path ?? "",
      language: scene.language ?? "text",
      before: hunkLines(scene.before?.code),
      after: hunkLines(scene.after?.code),
    }));
}
/** The narrator's view of `story`: at most MAX_DIGEST_CHARS of JSON. */
export function buildDigest(story: Story, changes: StoryChanges, stats: DiffStats | null): StoryDigest {
  const tests = { passed: 0, failed: 0 };
  for (const { episode } of story.members) {
    tests.passed += episode.testRuns?.passed ?? 0;
    tests.failed += episode.testRuns?.failed ?? 0;
  }
  const digest: StoryDigest = {
    kind: story.kind,
    ask: askOf(story),
    steps: stepsOf(story),
    turns: story.members.filter(({ role }) => role === "root" || role === "turn").length,
    files: changes.files
      .slice(0, MAX_DIGEST_FILES)
      .map(({ path, status, added, removed }) => ({ path, status, added, removed })),
    totals: stats === null ? null : { files: stats.files, added: stats.added, removed: stats.removed },
    tests,
    hunks: hunksOf(changes),
  };
  while (JSON.stringify(digest).length > MAX_DIGEST_CHARS && (digest.hunks.length > 0 || digest.files.length > 0)) {
    if (digest.hunks.length > 0) digest.hunks.pop();
    else digest.files.pop();
  }
  return digest;
}
