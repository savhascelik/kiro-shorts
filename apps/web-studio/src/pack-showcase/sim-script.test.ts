import { describe, expect, it } from "vitest";
import type { LoadedShort, PackCard } from "./pack-types";
import { buildSimulation, fakeHash, SIM_TOTAL_MS } from "./sim-script";
import { promptOf } from "./sim-prompts";

function short(card: Partial<PackCard>): LoadedShort {
  const base: PackCard = {
    id: "s",
    kind: "session",
    title: "T",
    startedAt: 0,
    endedAt: 1,
    turns: 1,
    steps: 0,
    complete: true,
    files: [{ status: "M", path: "apps/ide-extension/src/host/narrator/cli-status.ts", line: 3, added: 20, removed: 2 }],
    totals: { files: 3, added: 33, removed: 3 },
    testRuns: { passed: 0, failed: 0 },
    short: "ready",
    narrator: "ai",
    notice: null,
  };
  const storyboard = { title: "The ghost who looked signed out", persona: "ghost" };
  return { storyId: "cli-status-ghost", curated: true, record: { card: { ...base, ...card }, storyboard } } as unknown as LoadedShort;
}

describe("buildSimulation", () => {
  it("runs from the prompt hook to the badge within the time budget, in order", () => {
    const events = buildSimulation(short({}));
    expect(events[0]?.label).toBe("UserPromptSubmit");
    expect(events.at(-1)?.text).toBe("Shorts +1");
    expect(events.map((event) => event.kind)).toEqual(["hook", "tool", "stop", "git", "story", "narrator", "badge"]);
    expect(events.every((event, i) => i === 0 || event.atMs > (events[i - 1]?.atMs ?? 0))).toBe(true);
    expect(events.at(-1)?.atMs).toBeLessThan(SIM_TOTAL_MS);
    expect(events.find((event) => event.kind === "tool")?.text).toBe("fs_write narrator/cli-status.ts  +20 -2");
    expect(events.find((event) => event.kind === "git")?.text).toMatch(/^[0-9a-f]{7}\.\.[0-9a-f]{7}: 3 files, \+33 -3$/);
  });
  it("shows workflow steps and test runs for a workflow run", () => {
    const events = buildSimulation(short({ kind: "workflow-run", steps: 13, testRuns: { passed: 37, failed: 4 } }));
    const steps = events.filter((event) => event.kind === "step").map((event) => event.text);
    expect(steps[0]).toBe("run started, 13 steps");
    expect(steps.at(-1)).toBe("step 13 of 13 done");
    expect(events.some((event) => event.text.includes("37 passed, 4 failed"))).toBe(true);
    expect(events.find((event) => event.kind === "story")?.text).toContain("one workflow run (13 steps)");
  });
  it("is deterministic and has a prompt for every demo short", () => {
    expect(JSON.stringify(buildSimulation(short({})))).toBe(JSON.stringify(buildSimulation(short({}))));
    expect(fakeHash("a")).not.toBe(fakeHash("b"));
    for (const id of ["cli-status-ghost", "land-branch-crypt", "channel-workflow-lab", "stashed-merge-ghost", "headtts-spike-lab", "languages-crypt"]) {
      expect(promptOf(id, "x")).not.toContain("build this");
    }
    expect(promptOf("unknown", "A title")).toBe("Kiro, build this: A title.");
  });
});
