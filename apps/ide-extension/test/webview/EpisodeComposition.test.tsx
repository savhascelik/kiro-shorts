// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Scene } from "@kiro-shorts/core-parser";
import { REEL_FPS, REEL_HEIGHT, REEL_WIDTH, Thumbnail, type PreparedCode } from "@kiro-shorts/reel-player";
import type { Episode } from "../../src/shared/episode";
import { EpisodeComposition } from "../../src/webview/reel/EpisodeComposition";
import { buildEpisodeTimeline, type EpisodeTimeline } from "../../src/webview/reel/episode-timeline";
import { prepareEpisodeCode } from "../../src/webview/reel/use-episode-code";
import { installDomStubs } from "./dom-stubs";
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const EPISODE: Episode = {
  v: 1,
  id: "100-s1",
  sessionId: "s1",
  scope: "workspace",
  synthetic: false,
  startedAt: 50,
  stoppedAt: 100,
  writtenAt: 120,
  prompt: "Add a dark mode toggle",
  tools: [{ name: "fsWrite", count: 2 }],
  files: [],
  treeStart: null,
  treeEnd: null,
  changes: Array.from({ length: 8 }, (_, i) => ({ status: i === 0 ? "A" : "M", path: `src/file-${i}.ts` })),
  eventCount: 4,
};
const SCENE: Scene = {
  kind: "code",
  durationInFrames: 90,
  path: "src/file-0.ts",
  language: "typescript",
  before: { code: ["export const dark = false;"], startLine: 1 },
  after: { code: ["export const dark = true;"], startLine: 1 },
};
const TIMELINE = buildEpisodeTimeline(EPISODE, { scenes: [SCENE], files: [] }, "kiro-shorts");
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  installDomStubs();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
function renderAt(frame: number, code: PreparedCode | null = null, timeline: EpisodeTimeline = TIMELINE): void {
  act(() =>
    root.render(
      <Thumbnail
        component={EpisodeComposition}
        inputProps={{ timeline, code }}
        compositionWidth={REEL_WIDTH}
        compositionHeight={REEL_HEIGHT}
        fps={REEL_FPS}
        durationInFrames={timeline.durationInFrames}
        frameToDisplay={frame}
      />,
    ),
  );
}
describe("EpisodeComposition", () => {
  it("shows the prompt scene with its label and folder first", () => {
    renderAt(10);
    expect(container.textContent).toContain("PROMPT");
    expect(container.textContent).toContain("kiro-shorts");
    expect(container.textContent).toContain("Add a dark mode toggle");
    expect(container.textContent).not.toContain("CHANGES");
  });
  it("cuts a long prompt at 400 characters", () => {
    const long = buildEpisodeTimeline({ ...EPISODE, prompt: "x".repeat(500) }, null);
    renderAt(5, null, long);
    expect(container.textContent).toContain(`${"x".repeat(399)}…`);
    expect(container.textContent).not.toContain("x".repeat(400));
  });
  it("shows tools and at most six files, then +N more, in the activity scene", () => {
    const activity = TIMELINE.entries[1];
    renderAt((activity?.from ?? 0) + 20);
    expect(container.textContent).toContain("CHANGES");
    expect(container.textContent).toContain("fsWrite ×2");
    expect(container.textContent).toContain("src/file-5.ts");
    expect(container.textContent).not.toContain("src/file-6.ts");
    expect(container.textContent).toContain("+2 more");
  });
  it("shows a code entry as plain code before the code is prepared", () => {
    renderAt((TIMELINE.entries[2]?.from ?? 0) + 80);
    expect(container.querySelector('[data-testid="code-path"]')?.textContent).toBe("src/file-0.ts");
    expect(container.textContent).toContain("export const dark = true;");
  });
  it("shows highlighted tokens once the code is prepared", async () => {
    const code = await prepareEpisodeCode([SCENE]);
    expect(code[0]?.kind).toBe("tokens");
    renderAt((TIMELINE.entries[2]?.from ?? 0) + 80, code);
    expect(container.textContent).toContain("dark");
    expect(container.textContent).not.toContain("PROMPT");
  });
});
