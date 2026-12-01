// Stories, changes and digests for the narrator tests. Synthetic only.
import type { Scene } from "@kiro-shorts/core-parser";
import { groupStories, type Story } from "../../src/host/story/group-stories";
import type { StoryChanges } from "../../src/host/story/story-changes";
import { buildDigest, type StoryDigest } from "../../src/host/narrator/story-digest";
import type { StoryFile } from "../../src/shared/story";
import { episode, recordedEpisodes } from "./story-episodes";
export const SECRET_KEY = "sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
export function codeScene(path: string, before: string[], after: string[]): Scene {
  return {
    kind: "code",
    durationInFrames: 150,
    path,
    language: "typescript",
    before: { code: before, startLine: 1 },
    after: { code: after, startLine: 1 },
  };
}
export const FILES: StoryFile[] = [
  { status: "M", path: "apps/ide-extension/src/recorder/event-record.ts", line: 12, added: 30, removed: 4 },
  { status: "A", path: "apps/ide-extension/src/host/story/group-stories.ts", line: 1, added: 240, removed: 0 },
];
export const CHANGES: StoryChanges = {
  files: FILES,
  scenes: [codeScene("apps/ide-extension/src/recorder/event-record.ts", ["const a = 1;"], ["const a = 2;", "const b = 3;"])],
};
export const STATS = { files: 2, added: 270, removed: 4 };
/** The workflow-run story of the recorded fixture (5 passed, 1 failed test run). */
export function runStory(): Story {
  const stories = groupStories(recordedEpisodes().map((item) => ({ episode: item, root: "r" })));
  const run = stories.find((story) => story.kind === "workflow-run");
  if (run === undefined) throw new Error("fixture has no workflow run");
  return run;
}
/** A one-turn session story with `prompt` and optional test runs. */
export function sessionStory(prompt: string, testRuns?: { passed: number; failed: number }): Story {
  const turn = episode({ session: "sess_user", start: 1000, stop: 61000, prompt, testRuns });
  return { id: turn.id, root: "r", kind: "session", members: [{ episode: turn, role: "turn" }], startedAt: 1000, endedAt: 61000, closed: false };
}
export function sessionDigest(prompt = "Make the narrator voice a little warmer.", changes: StoryChanges = CHANGES): StoryDigest {
  return buildDigest(sessionStory(prompt), changes, STATS);
}
