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
}
/** The prompts a title is taken from, best first: workflow start, root, first user turn. */
export function titlePrompts(members: readonly StoryMember[]): (string | null)[] {
  return [
    members.find(({ episode }) => turnKind(episode.prompt) === "workflow-start")?.episode.prompt ?? null,
    members.find(({ role }) => role === "root")?.episode.prompt ?? null,
    members.find(({ role, episode }) => role === "turn" && turnKind(episode.prompt) === "user")?.episode.prompt ?? null,
  ];
}
/** Title of story from its best prompt, or FALLBACK_TITLE. */
export function titleOf(story: Story): string {
  for (const prompt of titlePrompts(story.members)) {
    if (prompt === null) continue;
    const title = storyTitle(prompt);
    if (title !== "") return title;
  }
  return FALLBACK_TITLE;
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
    title: titleOf(story),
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
