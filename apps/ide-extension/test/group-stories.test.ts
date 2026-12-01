import { describe, expect, it } from "vitest";
import { CHAIN_GAP_MS, CONTINUE_GAP_MS, dedupeEpisodes, groupStories, type Story } from "../src/host/story/group-stories";
import { turnKind } from "../src/host/story/turn-kind";
import type { Episode } from "../src/shared/episode";
import {
  CREATOR,
  LATER_TURN,
  NOTIFICATION,
  ROOT_TURN,
  STEPS,
  duplicate,
  episode,
  recordedEpisodes,
} from "./fixtures/story-episodes";
import * as Continued from "./fixtures/workflow-continuation";
import { continuationEpisodes } from "./fixtures/workflow-continuation";
const ROOT = "e:/work/repo";
const entries = (episodes: readonly Episode[], root = ROOT) => episodes.map((item) => ({ episode: item, root }));
const shape = (story: Story) => ({
  kind: story.kind,
  closed: story.closed,
  members: story.members.map(({ episode: item, role }) => [item.id, role]),
});
describe("turnKind", () => {
  it("tells user turns, workflow starts, notifications and machine prompts apart", () => {
    expect(turnKind("Fix the bug")).toBe("user");
    expect(turnKind(null)).toBe("user");
    expect(turnKind("  <workflow_prompt>\nTask")).toBe("workflow-start");
    expect(turnKind("<workflow_edit>x")).toBe("machine");
    expect(turnKind("<kiro_shorts_narration>\nWrite it")).toBe("machine");
    expect(turnKind("A workflow step sent you a notification.")).toBe("step-notification");
    expect(turnKind("A workflow you launched has finished")).toBe("notification");
    expect(turnKind("<steering_reminder> keep going")).toBe("machine");
  });
});
describe("dedupeEpisodes", () => {
  it("keeps the smallest id of a double-recorded pair only", () => {
    const step = STEPS[0] as Episode;
    const twin = duplicate(step);
    const other = episode({ session: "sess_other", start: step.startedAt, stop: step.stoppedAt + 400, prompt: "x" });
    const later = episode({ session: step.sessionId, start: (step.startedAt ?? 0) + 2500, stop: step.stoppedAt + 2500, prompt: "y" });
    expect(dedupeEpisodes([twin, other, step, later]).map((item) => item.id)).toEqual([step.id, other.id, later.id]);
    expect(dedupeEpisodes([twin, step])).toEqual([step]);
  });
});
describe("groupStories", () => {
  it("turns the recorded fixture into one closed workflow run and one session story", () => {
    const stories = groupStories(entries(recordedEpisodes()));
    expect(stories.map(shape)).toEqual([
      { kind: "session", closed: false, members: [[LATER_TURN.id, "turn"]] },
      {
        kind: "workflow-run",
        closed: true,
        members: [
          [ROOT_TURN.id, "root"],
          [CREATOR.id, "step"],
          ...STEPS.map((step) => [step.id, "step"]),
          [NOTIFICATION.id, "notification"],
        ],
      },
    ]);
    const run = stories[1] as Story;
    expect(run.id).toBe(ROOT_TURN.id);
    expect(run.root).toBe(ROOT);
    expect(run.startedAt).toBe(ROOT_TURN.startedAt);
    expect(run.endedAt).toBe(NOTIFICATION.stoppedAt);
    const ids = stories.flatMap((story) => story.members.map(({ episode: item }) => item));
    expect(ids.every((item) => item.scope === "global" && !item.synthetic)).toBe(true);
  });
  it("gives the same stories for any input order", () => {
    const sorted = groupStories(entries(recordedEpisodes()));
    expect(groupStories(entries([...recordedEpisodes()].reverse()))).toEqual(sorted);
  });
  it("starts a new story for a user turn 31 min after the last one in the same session", () => {
    const first = episode({ session: "s", start: 1_000_000, stop: 1_060_000, prompt: "one" });
    const near = episode({ session: "s", start: 1_060_000 + 29 * 60_000, stop: 1_060_000 + 30 * 60_000, prompt: "two" });
    const far = episode({ session: "s", start: near.stoppedAt + 31 * 60_000, stop: near.stoppedAt + 32 * 60_000, prompt: "three" });
    expect(groupStories(entries([first, near, far])).map(shape)).toEqual([
      { kind: "session", closed: false, members: [[far.id, "turn"]] },
      { kind: "session", closed: true, members: [[first.id, "turn"], [near.id, "turn"]] },
    ]);
  });
  it("chains a new session within 15 s of a run member's Stop, but not 20 s after", () => {
    const next = episode({ session: "s_next", start: CREATOR.stoppedAt + CHAIN_GAP_MS - 1, stop: CREATOR.stoppedAt + 60_000, prompt: "step" });
    const late = episode({ session: "s_late", start: next.stoppedAt + 20_000, stop: next.stoppedAt + 80_000, prompt: "unrelated" });
    const stories = groupStories(entries([ROOT_TURN, CREATOR, next, late]));
    expect(stories.map(shape)).toEqual([
      { kind: "session", closed: false, members: [[late.id, "turn"]] },
      { kind: "workflow-run", closed: false, members: [[ROOT_TURN.id, "root"], [CREATOR.id, "step"], [next.id, "step"]] },
    ]);
  });
  it("never mixes two folders", () => {
    const other = episode({ session: "s_b", start: CREATOR.stoppedAt + 1000, stop: CREATOR.stoppedAt + 9000, prompt: "other folder" });
    const stories = groupStories([...entries([ROOT_TURN, CREATOR]), ...entries([other], "e:/work/other")]);
    expect(stories.map((story) => [story.root, story.kind, story.members.length])).toEqual([
      ["e:/work/other", "session", 1],
      [ROOT, "workflow-run", 2],
    ]);
  });
  it("drops notifications outside a run and machine prompts", () => {
    const notice = episode({ session: "s", start: 1, stop: 2, prompt: "A workflow you launched failed." });
    const machine = episode({ session: "m", start: 10, stop: 20, prompt: "<steering_reminder> keep going" });
    expect(groupStories(entries([notice, machine]))).toEqual([]);
  });
  it("adds a session that starts inside a delegating turn to that turn's story", () => {
    const parent = episode({ session: "p", start: 0, stop: 100_000, prompt: "Ask a subagent to review", tools: ["invokeSubAgent"] });
    const child = episode({ session: "c", start: 50_000, stop: 80_000, prompt: "Review the diff" });
    const plain = episode({ session: "q", start: 200_000, stop: 300_000, prompt: "Plain", tools: ["readFile"] });
    const inside = episode({ session: "d", start: 250_000, stop: 260_000, prompt: "Own work" });
    expect(groupStories(entries([parent, child, plain, inside])).map(shape)).toEqual([
      { kind: "session", closed: false, members: [[plain.id, "turn"]] },
      { kind: "session", closed: false, members: [[inside.id, "turn"]] },
      { kind: "session", closed: false, members: [[parent.id, "turn"], [child.id, "step"]] },
    ]);
  });
  it("closes a run without its notification after 6 h without members", () => {
    expect(groupStories(entries([ROOT_TURN, CREATOR]))[0]?.closed).toBe(false);
    const later = episode({ session: "s_x", start: CREATOR.stoppedAt + 7 * 3_600_000, stop: CREATOR.stoppedAt + 7 * 3_600_000 + 1000, prompt: "later" });
    const run = groupStories(entries([ROOT_TURN, CREATOR, later])).find((story) => story.kind === "workflow-run");
    expect(run?.closed).toBe(true);
  });
  it("joins a delegating root-session turn to the open run only within 30 min of its last member", () => {
    expect(CONTINUE_GAP_MS).toBe(1_800_000);
    const turn = (after: number, prompt: string) =>
      episode({ session: ROOT_TURN.sessionId, start: CREATOR.stoppedAt + after, stop: CREATOR.stoppedAt + after + 60_000, prompt, tools: ["invokeSubAgent"] });
    const soon = turn(10 * 60_000, "Ask a subagent to check the step");
    expect(groupStories(entries([ROOT_TURN, CREATOR, soon])).map(shape)).toEqual([
      { kind: "workflow-run", closed: false, members: [[ROOT_TURN.id, "root"], [CREATOR.id, "step"], [soon.id, "turn"]] },
    ]);
    const late = turn(2 * 3_600_000, "Ask a subagent for something new");
    expect(groupStories(entries([ROOT_TURN, CREATOR, late])).map(shape)).toEqual([
      { kind: "session", closed: false, members: [[late.id, "turn"]] },
      { kind: "workflow-run", closed: false, members: [[ROOT_TURN.id, "root"], [CREATOR.id, "step"]] },
    ]);
  });
  it("keeps a continued run as one story: edit session, step notification, answer, converge, review and land", () => {
    const stories = groupStories(entries(continuationEpisodes()));
    expect(stories.map(shape)).toEqual([
      { kind: "session", closed: false, members: [[Continued.LATER.id, "turn"]] },
      { kind: "workflow-run", closed: true, members: Continued.RUN_MEMBERS.map(([item, role]) => [item.id, role]) },
    ]);
    expect(stories[1]?.id).toBe(Continued.ROOT_TURN.id);
    expect(groupStories(entries([...continuationEpisodes()].reverse()))).toEqual(stories);
  });
  it("drops a narration turn and a step notification outside any run", () => {
    const notice = episode({ session: "s", start: 1, stop: 2, prompt: "A workflow step sent you a notification." });
    expect(groupStories(entries([notice, Continued.NARRATION]))).toEqual([]);
  });
  it("opens a run without a root when no turn contains the workflow start", () => {
    const stories = groupStories(entries([CREATOR, ...STEPS.slice(0, 2)]));
    expect(stories.map(shape)).toEqual([
      { kind: "workflow-run", closed: false, members: [[CREATOR.id, "step"], ...STEPS.slice(0, 2).map((step) => [step.id, "step"])] },
    ]);
  });
});
