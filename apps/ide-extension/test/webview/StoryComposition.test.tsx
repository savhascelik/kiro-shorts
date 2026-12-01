// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Scene } from "@kiro-shorts/core-parser";
import { REEL_FPS, REEL_HEIGHT, REEL_WIDTH, Thumbnail, type PreparedCodeScene } from "@kiro-shorts/reel-player";
import type { StoryCard } from "../../src/shared/story";
import { StoryComposition } from "../../src/webview/reel/StoryComposition";
import { buildStoryTimeline } from "../../src/webview/reel/story-timeline";
import { prepareStoryCode } from "../../src/webview/reel/use-story-code";
import { installDomStubs } from "./dom-stubs";
import { CARD, SCENE, STORYBOARD } from "./story-fixtures";
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const TIMELINE = buildStoryTimeline(STORYBOARD, true);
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
function renderAt(
  frame: number,
  options: { code?: PreparedCodeScene | null; scene?: Scene | null; card?: StoryCard } = {},
): void {
  const scene = options.scene === undefined ? SCENE : options.scene;
  const timeline = scene === null ? buildStoryTimeline(STORYBOARD, false) : TIMELINE;
  act(() =>
    root.render(
      <Thumbnail
        component={StoryComposition}
        inputProps={{ timeline, storyboard: STORYBOARD, card: options.card ?? CARD, scene, code: options.code ?? null }}
        compositionWidth={REEL_WIDTH}
        compositionHeight={REEL_HEIGHT}
        fps={REEL_FPS}
        durationInFrames={timeline.durationInFrames}
        frameToDisplay={frame}
      />,
    ),
  );
}
const entry = (kind: string) => TIMELINE.entries.find((item) => item.kind === kind);
const litWords = () =>
  container.querySelectorAll('[data-word-state="spoken"], [data-word-state="active"]').length;
describe("StoryComposition", () => {
  it("opens on the hook beat with the title, the persona and the mood", () => {
    renderAt(0);
    expect(container.querySelector('[data-beat="hook"]')).not.toBeNull();
    expect(container.textContent).toContain("The recorder learns test outcomes");
    expect(container.textContent).toContain("The Mad Scientist");
    expect(container.querySelector('[data-testid="story-mood"]')?.textContent).toBe("triumphant");
    expect(container.querySelector('[data-testid="karaoke-caption"]')?.textContent).toContain(
      "Behold, the recorder now hears every test run.",
    );
  });
  it("lights more caption words at a later frame of the same beat", () => {
    renderAt(10);
    const early = litWords();
    renderAt((entry("hook")?.durationInFrames ?? 0) - 10);
    expect(litWords()).toBeGreaterThan(early);
  });
  it("lists the changed files and the effort in the work beat", () => {
    renderAt((entry("work")?.from ?? 0) + 20);
    expect(container.querySelectorAll('[data-testid="work-file"]')).toHaveLength(3);
    expect(container.textContent).toContain("+40");
    expect(container.textContent).toContain("5 workflow steps");
    expect(container.textContent).toContain("2 test runs passed, 0 failed");
  });
  it("shows the code path in a window-chrome card without the scene narration", () => {
    renderAt((entry("code")?.from ?? 0) + 60);
    expect(container.querySelector('[data-testid="code-path"]')?.textContent).toBe(SCENE.path);
    expect(container.querySelector('[data-testid="window-chrome"]')).not.toBeNull();
    expect(container.textContent).not.toContain("Scene narration that the code beat must not show.");
    expect(container.querySelector('[data-testid="karaoke-caption"]')?.textContent).toContain("key moment");
  });
  it("shows highlighted tokens once the code is prepared", async () => {
    const code = await prepareStoryCode(SCENE);
    expect(code?.kind).toBe("tokens");
    renderAt((entry("code")?.from ?? 0) + 170, { code });
    expect(container.querySelector('[data-testid="code-transition"]')).not.toBeNull();
    expect(container.textContent).toContain("TEST_COMMAND");
  });
  it("ends on the result stat and a test badge", () => {
    renderAt((entry("result")?.from ?? 0) + 30);
    expect(container.querySelector('[data-testid="result-stat"]')?.textContent).toBe("3 files");
    expect(container.querySelector('[data-testid="test-badge"]')?.textContent).toBe("TESTS PASSED");
    renderAt((entry("result")?.from ?? 0) + 30, { card: { ...CARD, testRuns: { passed: 1, failed: 2 } } });
    expect(container.querySelector('[data-testid="test-badge"]')?.textContent).toBe("2 TEST RUNS FAILED");
  });
  it("skips the code beat when the short has no scene", () => {
    const timeline = buildStoryTimeline(STORYBOARD, false);
    renderAt((timeline.entries[2]?.from ?? 0) + 5, { scene: null });
    expect(container.querySelector('[data-beat="result"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="code-path"]')).toBeNull();
  });
});
