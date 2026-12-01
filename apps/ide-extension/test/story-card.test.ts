import { describe, expect, it } from "vitest";
import { groupStories, type Story } from "../src/host/story/group-stories";
import { FALLBACK_TITLE, RUN_FALLBACK_TITLE, buildStoryCard, titleOf, type StoryCardInput } from "../src/host/story/story-card";
import { storyTitle } from "../src/host/story/story-text";
import { MAX_CARD_FILES, isStoryCard, isStoryFile, type StoryFile } from "../src/shared/story";
import { ROOT_TURN, episode, recordedEpisodes } from "./fixtures/story-episodes";
import * as Continued from "./fixtures/workflow-continuation";
import { continuationEpisodes } from "./fixtures/workflow-continuation";
const file = (n: number): StoryFile => ({ status: "M", path: `src/f${n}.ts`, line: n + 1, added: n, removed: 1 });
const INPUT: StoryCardInput = {
  stats: { files: 10, added: 45, removed: 10 },
  files: Array.from({ length: 10 }, (_, n) => file(n)),
  complete: true,
  short: "none",
  narrator: null,
  notice: null,
};
const stories = groupStories(recordedEpisodes().map((item) => ({ episode: item, root: "r" })));
const run = stories.find((story) => story.kind === "workflow-run") as Story;
describe("buildStoryCard", () => {
  it("summarises a workflow run", () => {
    const card = buildStoryCard(run, INPUT);
    expect(isStoryCard(card)).toBe(true);
    expect(card).toMatchObject({
      id: run.id,
      kind: "workflow-run",
      startedAt: run.startedAt,
      endedAt: run.endedAt,
      turns: 1,
      steps: 6,
      complete: true,
      totals: { files: 10, added: 45, removed: 10 },
      testRuns: { passed: 5, failed: 1 },
      short: "none",
      narrator: null,
      notice: null,
    });
    expect(card.title).toBe("Plan the story feed and launch the build workflow");
    expect(card.title.length).toBeLessThanOrEqual(60);
    expect(card.files).toHaveLength(MAX_CARD_FILES);
  });
  it("titles a session by its first user turn and falls back without prompts", () => {
    const turn = episode({ session: "s", start: 1, stop: 2, prompt: "Fix the narrator voice. Then ship." });
    const blank = episode({ session: "s", start: 1, stop: 2, prompt: null });
    const session = (item: typeof turn): Story => ({ id: item.id, root: "r", kind: "session", members: [{ episode: item, role: "turn" }], startedAt: 1, endedAt: 2, closed: false });
    const card = buildStoryCard(session(turn), { ...INPUT, stats: null, files: [], short: "ready", narrator: "template", notice: "Kiro CLI is signed out" });
    expect(card).toMatchObject({ title: "Fix the narrator voice", turns: 1, steps: 0, totals: null, testRuns: { passed: 0, failed: 0 } });
    expect(isStoryCard(card)).toBe(true);
    expect(buildStoryCard(session(blank), INPUT).title).toBe(FALLBACK_TITLE);
  });
  it("uses the short's storyboard title when one is given", () => {
    expect(buildStoryCard(run, { ...INPUT, title: "Rest in peace" }).title).toBe("Rest in peace");
    expect(buildStoryCard(run, { ...INPUT, title: null }).title).toBe("Plan the story feed and launch the build workflow");
  });
});
describe("titleOf", () => {
  const BRIEF_PREFIXES = ["Task:", "This is an edit", "A workflow", "Review the whole", "Land the", "Implement FEAT", "<"];
  it("titles a continued run by its root prompt and never by a machine brief", () => {
    const all = [
      ...groupStories(continuationEpisodes().map((item) => ({ episode: item, root: "r" }))),
      ...stories,
    ];
    const titles = all.map(titleOf);
    expect(titles.filter((title) => BRIEF_PREFIXES.some((prefix) => title.startsWith(prefix)))).toEqual([]);
    const continued = all.find((story) => story.id === Continued.ROOT_TURN.id) as Story;
    expect(titleOf(continued)).toBe(storyTitle(Continued.ROOT_TURN.prompt ?? ""));
    expect(titleOf(run)).toBe(storyTitle(ROOT_TURN.prompt ?? ""));
  });
  it("titles a rootless run by the workflow name of its closing notification, then a fallback", () => {
    const rootless = [Continued.CREATOR, Continued.WORKTREE, Continued.PLANNER];
    const closed = groupStories([...rootless, Continued.CLOSING].map((item) => ({ episode: item, root: "r" })));
    expect(closed.map((story) => [story.kind, titleOf(story)])).toEqual([["workflow-run", "Demo run"]]);
    const open = groupStories(rootless.map((item) => ({ episode: item, root: "r" })));
    expect(open.map(titleOf)).toEqual([RUN_FALLBACK_TITLE]);
  });
});
describe("isStoryCard and isStoryFile", () => {
  const card = buildStoryCard(run, INPUT);
  it("rejects wrong shapes without throwing", () => {
    for (const bad of [
      null,
      [],
      "card",
      { ...card, extra: 1 },
      { ...card, kind: "run" },
      { ...card, files: [...card.files, file(1)] },
      { ...card, totals: { files: 1, added: 1 } },
      { ...card, testRuns: { passed: -1, failed: 0 } },
      { ...card, short: "done" },
      { ...card, narrator: "llm" },
      { ...card, notice: 3 },
      { ...card, turns: 1.5 },
    ]) {
      expect(isStoryCard(bad)).toBe(false);
    }
    const { notice: _notice, ...missing } = card;
    expect(isStoryCard(missing)).toBe(false);
  });
  it("checks file status letters, lines and counts", () => {
    expect(isStoryFile(file(1))).toBe(true);
    expect(isStoryFile({ ...file(1), line: null })).toBe(true);
    for (const bad of [{ ...file(1), status: "X" }, { ...file(1), line: 0 }, { ...file(1), added: -1 }, { ...file(1), more: true }]) {
      expect(isStoryFile(bad)).toBe(false);
    }
  });
});
