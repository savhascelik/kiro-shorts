// The card the webview shows for one story. Pure, no Node imports.
import {
  MAX_CARD_FILES,
  type DiffStats,
  type NarratorSource,
  type ShortState,
  type StoryCard,
  type StoryFile,
} from "../../shared/story";
import type { Story, StoryMember } from "./group-stories";
import { storyTitle } from "./story-text";
import { areaTitle, isInstructionLike } from "./title-guard";
import { turnKind } from "./turn-kind";
/** Title of a story without any usable prompt. */
export const FALLBACK_TITLE = "Kiro session";
export interface StoryCardInput {
  stats: DiffStats | null;
  files: StoryFile[];
  complete: boolean;
  short: ShortState;
  narrator: NarratorSource | null;
  notice: string | null;
  /** The short's storyboard title; null or absent takes the title from the prompts. */
  title?: string | null;
}
/** Title of a workflow run without a usable prompt or workflow name. */
export const RUN_FALLBACK_TITLE = "Kiro workflow run";
const LAUNCHED_NAME = /^A workflow you launched \("([^"]+)"\)/;
/** The user's prompts a title is taken from, best first: root, first user turn. */
export function titlePrompts(members: readonly StoryMember[]): (string | null)[] {
  return [
    members.find(({ role }) => role === "root")?.episode.prompt ?? null,
    members.find(({ role, episode }) => role === "turn" && turnKind(episode.prompt) === "user")?.episode.prompt ?? null,
  ];
}
/** The workflow name of a closing notification member as words, or "". */
function workflowName(members: readonly StoryMember[]): string {
  for (const { role, episode } of members) {
    if (role !== "notification" || episode.prompt === null) continue;
    const name = LAUNCHED_NAME.exec(episode.prompt.trimStart())?.[1]?.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim() ?? "";
    if (name !== "") return storyTitle(name.charAt(0).toUpperCase() + name.slice(1));
  }
  return "";
}
/**
 * Title of story from its best prompt or workflow name, then from the area
 * it changed, or a fallback. Text that reads like an agent brief or a system
 * message is never a title (title-guard.ts).
 */
export function titleOf(story: Story): string {
  for (const prompt of titlePrompts(story.members)) {
    if (prompt === null || isInstructionLike(prompt)) continue;
    const title = storyTitle(prompt);
    if (title !== "" && !isInstructionLike(title)) return title;
  }
  const name = workflowName(story.members);
  if (name !== "" && !isInstructionLike(name)) return name;
  const area = areaTitle(story.members);
  if (area !== "") return storyTitle(area);
  return story.kind === "workflow-run" ? RUN_FALLBACK_TITLE : FALLBACK_TITLE;
}
export function buildStoryCard(story: Story, input: StoryCardInput): StoryCard {
  const testRuns = { passed: 0, failed: 0 };
  for (const { episode } of story.members) {
    testRuns.passed += episode.testRuns?.passed ?? 0;
    testRuns.failed += episode.testRuns?.failed ?? 0;
  }
  return {
    id: story.id,
    kind: story.kind,
    title: input.title ?? titleOf(story),
    startedAt: story.startedAt,
    endedAt: story.endedAt,
    turns: story.members.filter(({ role }) => role === "root" || role === "turn").length,
    steps: story.members.filter(({ role }) => role === "step").length,
    complete: input.complete,
    files: input.files.slice(0, MAX_CARD_FILES).map((file) => ({ ...file })),
    totals: input.stats === null ? null : { files: input.stats.files, added: input.stats.added, removed: input.stats.removed },
    testRuns,
    short: input.short,
    narrator: input.narrator,
    notice: input.notice,
  };
}
