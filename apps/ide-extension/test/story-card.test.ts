import { describe, expect, it } from "vitest";
import { groupStories, type Story } from "../src/host/story/group-stories";
import { FALLBACK_TITLE, buildStoryCard, type StoryCardInput } from "../src/host/story/story-card";
import { MAX_CARD_FILES, isStoryCard, isStoryFile, type StoryFile } from "../src/shared/story";
import { episode, recordedEpisodes } from "./fixtures/story-episodes";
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
    expect(card.title.startsWith("Task: turn the kiro-shorts IDE extension")).toBe(true);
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
