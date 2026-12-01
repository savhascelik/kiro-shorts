// Synthetic story short data shared by the webview story tests.
import type { Scene } from "@kiro-shorts/core-parser";
import { fallbackSceneScript, type SceneScript } from "@kiro-shorts/scene-script";
import type { StoryCard } from "../../src/shared/story";
import type { Storyboard } from "../../src/shared/storyboard";
/** The deterministic scene script of `board` (a workflow run with passed tests, like CARD). */
export function scriptFor(board: Storyboard, card: Pick<StoryCard, "kind" | "testRuns"> = CARD): SceneScript {
  return fallbackSceneScript({
    seed: board.storyId,
    narrator: board.persona,
    mood: board.mood,
    beats: board.beats.map((beat) => beat.kind),
    workflow: card.kind === "workflow-run",
    testsPassed: card.testRuns.passed,
    testsFailed: card.testRuns.failed,
  });
}
export const STORYBOARD: Storyboard = {
  v: 1,
  storyId: "100-s1",
  memberIds: ["100-s1", "200-s2"],
  source: "template",
  model: null,
  title: "The recorder learns test outcomes",
  language: "en",
  persona: "mad-scientist",
  mood: "triumphant",
  beats: [
    { kind: "hook", narration: "Behold, the recorder now hears every test run." },
    { kind: "work", narration: "Five workflow steps changed three files." },
    { kind: "code", narration: "The key moment is in the event record file." },
    { kind: "result", narration: "Forty lines in, six out. The tests passed." },
  ],
  codeMoment: 0,
  fallbackReason: "no-ai",
};
export const CARD: StoryCard = {
  id: "100-s1",
  kind: "workflow-run",
  title: "The recorder learns test outcomes",
  startedAt: 100,
  endedAt: 900,
  turns: 2,
  steps: 5,
  complete: true,
  files: [
    { status: "M", path: "apps/ide-extension/src/recorder/event-record.ts", line: 12, added: 30, removed: 4 },
    { status: "A", path: "apps/ide-extension/test/event-record.test.ts", line: 1, added: 8, removed: 0 },
    { status: "M", path: "apps/ide-extension/src/shared/episode.ts", line: 40, added: 2, removed: 2 },
  ],
  totals: { files: 3, added: 40, removed: 6 },
  testRuns: { passed: 2, failed: 0 },
  short: "ready",
  narrator: "template",
  notice: null,
};
export const SCENE: Scene = {
  kind: "code",
  durationInFrames: 90,
  path: "apps/ide-extension/src/recorder/event-record.ts",
  language: "typescript",
  narration: "Scene narration that the code beat must not show.",
  before: { code: ["export const TEST = 1;"], startLine: 12 },
  after: { code: ["export const TEST_COMMAND = /vitest/;"], startLine: 12 },
};
/** The deterministic (fallback) scene script of STORYBOARD and CARD. */
export const SCRIPT: SceneScript = scriptFor(STORYBOARD, CARD);
