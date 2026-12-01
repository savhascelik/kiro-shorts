// StoryEngine with injected git, clock and timer fakes over the synthetic
// workflow-run fixture.
import { describe, expect, it, vi } from "vitest";
import type { StoryEntry } from "../src/host/story/group-stories";
import { STORY_TICK_MS, StoryEngine, type StoryEngineDeps } from "../src/host/story/story-engine";
import type { DiffStats } from "../src/shared/story";
import { STORY_DIFF } from "./fixtures/story-diff";
import { LATER_TURN, NOTIFICATION, episode, recordedEpisodes } from "./fixtures/story-episodes";
const RUN_STATS: DiffStats = { files: 2, added: 4, removed: 1 };
const SMALL: DiffStats = { files: 1, added: 3, removed: 0 };
const NO_INFO = () => ({ short: "none" as const, narrator: null, notice: null });
function setup(overrides: Partial<StoryEngineDeps> = {}) {
  const entries: StoryEntry[] = recordedEpisodes().map((item) => ({ episode: item, root: "/r" }));
  const clock = { now: LATER_TURN.stoppedAt + 60_000 };
  const ticks: (() => void)[] = [];
  const numstat = vi.fn(async (_root: string, from: string): Promise<DiffStats | null> =>
    from === LATER_TURN.treeStart ? SMALL : RUN_STATS,
  );
  const diff = vi.fn(async (): Promise<string | null> => STORY_DIFF);
  const engine = new StoryEngine({
    episodes: () => entries,
    numstat,
    diff,
    now: () => clock.now,
    activeAt: () => null,
    trusted: () => true,
    timer: (callback, ms) => {
      expect(ms).toBe(STORY_TICK_MS);
      ticks.push(callback);
      return { dispose: () => ticks.splice(0) };
    },
    ...overrides,
  });
  return { engine, entries, clock, ticks, numstat, diff };
}
describe("StoryEngine", () => {
  it("lists only worthy stories as cards, with the story diff's files and scenes", async () => {
    const { engine } = setup();
    await engine.start();
    const cards = engine.cards(NO_INFO);
    expect(cards).toHaveLength(1);
    const card = cards[0];
    expect(card?.kind).toBe("workflow-run");
    // The workflow creator and the five chained steps.
    expect(card?.steps).toBe(6);
    expect(card?.title).toMatch(/^Task: turn the kiro-shorts IDE extension/);
    expect(card?.totals).toEqual(RUN_STATS);
    expect(card?.files.map((file) => [file.status, file.path, file.line, file.added, file.removed])).toEqual([
      ["M", "src/a.ts", 2, 2, 1],
      ["A", "src/b.ts", 1, 2, 0],
    ]);
    expect(card?.complete).toBe(true);
    expect(engine.story(card?.id ?? "")?.changes.scenes.length).toBeGreaterThan(0);
    expect(JSON.stringify(cards)).not.toContain(":\\");
  });
  it("caches stats per tree pair and changes per story", async () => {
    const { engine, numstat, diff } = setup();
    await engine.start();
    await engine.refresh();
    await engine.refresh();
    expect(numstat).toHaveBeenCalledTimes(2);
    expect(diff).toHaveBeenCalledTimes(1);
  });
  it("reports a story once per member count when it turns complete, the session on the tick", async () => {
    const { engine, clock, ticks, entries } = setup();
    clock.now = LATER_TURN.stoppedAt + 1000;
    const completed: string[] = [];
    engine.onComplete((known) => completed.push(`${known.story.kind}:${known.memberIds.length}`));
    await engine.start();
    expect(completed).toEqual(["workflow-run:8"]);
    clock.now = LATER_TURN.stoppedAt + 11 * 60_000;
    ticks[0]?.();
    await engine.refresh();
    expect(completed).toEqual(["workflow-run:8", "session:1"]);
    await engine.refresh();
    expect(completed).toHaveLength(2);
    const later = episode({ session: LATER_TURN.sessionId, start: LATER_TURN.stoppedAt + 5000, stop: LATER_TURN.stoppedAt + 9000, prompt: "And the README." });
    entries.push({ episode: later, root: "/r" });
    clock.now = later.stoppedAt + 11 * 60_000;
    await engine.refresh();
    expect(completed).toEqual(["workflow-run:8", "session:1", "session:2"]);
  });
  it("calls onChange only when the stories change", async () => {
    const { engine, entries } = setup();
    const changes = vi.fn();
    engine.onChange(changes);
    await engine.start();
    await engine.refresh();
    expect(changes).toHaveBeenCalledTimes(1);
    entries.push({ episode: episode({ session: "sess_new", start: NOTIFICATION.stoppedAt + 9e6, stop: NOTIFICATION.stoppedAt + 9.1e6, prompt: "Hi" }), root: "/r" });
    await engine.refresh();
    expect(changes).toHaveBeenCalledTimes(2);
  });
  it("runs no git in Restricted Mode and judges worth by the recorded changes", async () => {
    const recorded = episode({ session: "sess_x", start: 10, stop: 20, prompt: "Edit two files", changes: ["src/a.ts", "C:\\abs\\x.ts", ".worktrees/v/src/b.ts"] });
    const { engine, numstat, diff } = setup({ trusted: () => false, episodes: () => [{ episode: recorded, root: "/r" }] });
    await engine.start();
    expect(numstat).not.toHaveBeenCalled();
    expect(diff).not.toHaveBeenCalled();
    const cards = engine.cards(NO_INFO);
    expect(cards.map((card) => card.files.map((file) => file.path))).toEqual([["src/a.ts", "src/b.ts"]]);
    expect(cards[0]?.totals).toBeNull();
  });
  it("stops the tick on dispose", async () => {
    const { engine, ticks } = setup();
    await engine.start();
    expect(ticks).toHaveLength(1);
    engine.dispose();
    expect(ticks).toHaveLength(0);
  });
});
