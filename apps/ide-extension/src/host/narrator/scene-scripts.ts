// Scene scripts of story shorts. A narrator reply's shots are merged with the
// deterministic script (an invalid shot becomes its beat's fallback shot);
// a posted short plays the narrator's script only while animated shorts are
// on, else the deterministic script built from the storyboard and story
// facts, seeded with the story id. Pure, no vscode.
import { fallbackSceneScript, mergeShots, type FallbackContext, type SceneScript, type Shot } from "@kiro-shorts/scene-script";
import type { StoryCard } from "../../shared/story";
import type { Storyboard } from "../../shared/storyboard";
import type { Story } from "../story/group-stories";
/** What a narrator run returns: the storyboard and, for an animated AI short, the narrator's scene script. */
export interface NarrationResult {
  storyboard: Storyboard;
  script: SceneScript | null;
}
/** The story facts the deterministic script depends on. */
export interface ScriptFacts {
  workflow: boolean;
  testsPassed: number;
  testsFailed: number;
}
export function storyScriptFacts(story: Story): ScriptFacts {
  let testsPassed = 0;
  let testsFailed = 0;
  for (const { episode } of story.members) {
    testsPassed += episode.testRuns?.passed ?? 0;
    testsFailed += episode.testRuns?.failed ?? 0;
  }
  return { workflow: story.kind === "workflow-run", testsPassed, testsFailed };
}
export function cardScriptFacts(card: StoryCard): ScriptFacts {
  return { workflow: card.kind === "workflow-run", testsPassed: card.testRuns.passed, testsFailed: card.testRuns.failed };
}
function contextOf(board: Storyboard, facts: ScriptFacts): FallbackContext {
  return {
    seed: board.storyId,
    narrator: board.persona,
    mood: board.mood,
    beats: board.beats.map((beat) => beat.kind),
    ...facts,
  };
}
/** The narrator's script from checked `shots` (null entries filled in), or null when there were none. */
export function replyScript(board: Storyboard, shots: readonly (Shot | null)[] | null, facts: ScriptFacts): SceneScript | null {
  return shots === null ? null : mergeShots(shots, contextOf(board, facts));
}
/** The script a webview plays: the stored narrator script while `animated` is on, else the deterministic one. */
export function postedScript(board: Storyboard, stored: SceneScript | null, facts: ScriptFacts, animated: boolean): SceneScript {
  return animated && stored !== null ? stored : fallbackSceneScript(contextOf(board, facts));
}
