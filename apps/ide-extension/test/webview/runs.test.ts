import { describe, expect, it } from "vitest";
import type { UiStreamEvent } from "../../src/shared/stream";
import { groupRuns } from "../../src/webview/runs";
const ev = (at: number, trigger: string, sessionId: string, extra: Partial<UiStreamEvent> = {}): UiStreamEvent => ({
  at,
  trigger,
  sessionId,
  folder: sessionId === "a" ? "alpha" : "beta",
  ...extra,
});
describe("groupRuns", () => {
  it("makes one run per prompt .. Stop with tool and distinct file counts", () => {
    const runs = groupRuns([
      ev(10, "UserPromptSubmit", "a", { prompt: "Add login" }),
      ev(11, "PostToolUse", "a", { toolName: "fsWrite", filePath: "src/a.ts" }),
      ev(12, "PostFileSave", "a", { filePath: "src/a.ts" }),
      ev(13, "PostToolUse", "a", { toolName: "fsWrite", filePath: "src/b.ts" }),
      ev(14, "Stop", "a"),
    ]);
    expect(runs).toEqual([
      { sessionId: "a", folder: "alpha", prompt: "Add login", startedAt: 10, stoppedAt: 14, toolCount: 2, fileCount: 2 },
    ]);
  });
  it("keeps interleaved sessions apart and lists the newest run first", () => {
    const runs = groupRuns([
      ev(10, "UserPromptSubmit", "a", { prompt: "first" }),
      ev(11, "UserPromptSubmit", "b", { prompt: "second" }),
      ev(12, "PostToolUse", "b", { toolName: "readFile" }),
      ev(13, "Stop", "a"),
      ev(20, "UserPromptSubmit", "a", { prompt: "third" }),
    ]);
    expect(runs.map((run) => [run.prompt, run.folder, run.stoppedAt, run.toolCount])).toEqual([
      ["third", "alpha", null, 0],
      ["second", "beta", null, 1],
      ["first", "alpha", 13, 0],
    ]);
  });
  it("reads events in time order even when they arrive out of order", () => {
    const runs = groupRuns([ev(14, "Stop", "a"), ev(10, "UserPromptSubmit", "a", { prompt: "p" })]);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ prompt: "p", startedAt: 10, stoppedAt: 14 });
  });
  it("turns a Stop without a prompt into a closed run without prompt, and ignores stray tool events", () => {
    const runs = groupRuns([ev(5, "PostToolUse", "b", { toolName: "x" }), ev(6, "Stop", "b")]);
    expect(runs).toEqual([
      { sessionId: "b", folder: "beta", prompt: null, startedAt: 6, stoppedAt: 6, toolCount: 0, fileCount: 0 },
    ]);
  });
  it("returns no runs for no events", () => {
    expect(groupRuns([])).toEqual([]);
  });
});
