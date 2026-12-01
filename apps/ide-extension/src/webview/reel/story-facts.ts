// The story numbers an animated short may show (through stat props), taken
// from the story card. Pure: the same card always gives the same facts.
import type { SceneFacts } from "@kiro-shorts/scene-script";
import type { StoryCard } from "../../shared/story";
/** "+added −removed" of the story (the card totals, else the listed files). */
export function lineCounts(card: StoryCard): { added: number; removed: number } {
  if (card.totals !== null) return { added: card.totals.added, removed: card.totals.removed };
  return card.files.reduce(
    (sum, file) => ({ added: sum.added + file.added, removed: sum.removed + file.removed }),
    { added: 0, removed: 0 },
  );
}
/** The scene facts of `card`: files and lines changed, steps, turns and test runs. */
export function storyFacts(card: StoryCard): SceneFacts {
  const { added, removed } = lineCounts(card);
  return {
    files: card.totals?.files ?? card.files.length,
    added,
    removed,
    steps: card.steps,
    turns: card.turns,
    testsPassed: card.testRuns.passed,
    testsFailed: card.testRuns.failed,
  };
}
