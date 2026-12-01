// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Scene } from "@kiro-shorts/core-parser";
import { REEL_FPS, REEL_HEIGHT, REEL_WIDTH, Thumbnail, type PreparedCodeScene } from "@kiro-shorts/reel-player";
import type { SceneScript } from "@kiro-shorts/scene-script";
import type { StoryCard } from "../../src/shared/story";
import type { Storyboard } from "../../src/shared/storyboard";
import { StoryComposition } from "../../src/webview/reel/StoryComposition";
import { storyFacts } from "../../src/webview/reel/story-facts";
import { buildStoryTimeline } from "../../src/webview/reel/story-timeline";
import { prepareStoryCode } from "../../src/webview/reel/use-story-code";
import { installDomStubs } from "./dom-stubs";
import { CARD, SCENE, SCRIPT, scriptFor, STORYBOARD } from "./story-fixtures";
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
interface RenderOptions {
  code?: PreparedCodeScene | null;
  scene?: Scene | null;
  card?: StoryCard;
  script?: SceneScript;
  storyboard?: Storyboard;
}
function renderAt(frame: number, options: RenderOptions = {}): void {
  const scene = options.scene === undefined ? SCENE : options.scene;
  const timeline = scene === null ? buildStoryTimeline(STORYBOARD, false) : TIMELINE;
  const inputProps = {
    timeline,
    storyboard: options.storyboard ?? STORYBOARD,
    card: options.card ?? CARD,
    script: options.script ?? SCRIPT,
    scene,
    code: options.code ?? null,
  };
  act(() =>
    root.render(
      <Thumbnail
        component={StoryComposition}
        inputProps={inputProps}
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
const statValues = () => [...container.querySelectorAll('[data-testid="stat-value"]')].map((el) => el.textContent);
const text = (selector: string) => container.querySelector(selector)?.textContent;
describe("StoryComposition", () => {
  it("opens on the animated hook shot with the title and the narrator", () => {
    renderAt(0);
    expect(container.querySelector('[data-beat="hook"] [data-testid="animated-shot"]')).not.toBeNull();
    expect(text('[data-testid="shot-title"]')).toBe("The recorder learns test outcomes");
    expect(container.querySelector('[data-cast="mad-scientist"]')).not.toBeNull();
    expect(text('[data-testid="karaoke-caption"]')).toContain("Behold, the recorder now hears every test run.");
    expect(container.querySelector('[data-testid="persona-glow"]')).not.toBeNull();
  });
  it("draws the same frame the same way", () => {
    renderAt(45);
    const first = container.innerHTML;
    renderAt(45);
    expect(container.innerHTML).toBe(first);
  });
  it("lights more caption words at a later frame of the same beat", () => {
    renderAt(10);
    const early = litWords();
    renderAt((entry("hook")?.durationInFrames ?? 0) - 10);
    expect(litWords()).toBeGreaterThan(early);
  });
  it("shows the story numbers on the work shot's props", () => {
    renderAt((entry("work")?.from ?? 0) + 60);
    expect(container.querySelector('[data-beat="work"] [data-prop="file-stack"]')).not.toBeNull();
    expect(statValues()).toContain("5");
    expect(container.textContent).toContain("steps");
    expect(container.querySelector('[data-testid="shot-title"]')).toBeNull();
  });
  it("names the story numbers in the short's language", () => {
    const units = () => [...container.querySelectorAll('[data-testid="stat-unit"]')].map((el) => el.textContent);
    renderAt((entry("work")?.from ?? 0) + 60);
    expect(units()).toEqual(["files", "steps"]);
    renderAt((entry("work")?.from ?? 0) + 60, { storyboard: { ...STORYBOARD, language: "tr" } });
    expect(units()).toEqual(["dosya", "adım"]);
    renderAt((entry("work")?.from ?? 0) + 60, { storyboard: { ...STORYBOARD, language: "es" } });
    expect(units()).toEqual(["archivos", "pasos"]);
  });
  it("shows the code scene in the code window without the scene narration", () => {
    renderAt((entry("code")?.from ?? 0) + 60);
    const window = container.querySelector('[data-beat="code"] [data-prop="code-window"]');
    expect(window?.querySelector('[data-testid="code-path"]')?.textContent).toBe(SCENE.path);
    expect(window?.querySelector('[data-testid="window-chrome"]')).not.toBeNull();
    expect(container.querySelector('[data-cast="mad-scientist"]')).not.toBeNull();
    expect(container.textContent).not.toContain("Scene narration that the code beat must not show.");
    expect(text('[data-testid="karaoke-caption"]')).toContain("key moment");
  });
  it("shows highlighted tokens once the code is prepared", async () => {
    const code = await prepareStoryCode(SCENE);
    expect(code?.kind).toBe("tokens");
    renderAt((entry("code")?.from ?? 0) + 170, { code });
    expect(container.querySelector('[data-prop="code-window"] [data-testid="code-transition"]')).not.toBeNull();
    expect(container.textContent).toContain("TEST_COMMAND");
  });
  it("ends on the test outcome of the story", () => {
    renderAt((entry("result")?.from ?? 0) + 60);
    expect(container.querySelector('[data-beat="result"] [data-prop="test-tube"]')).not.toBeNull();
    expect(container.querySelector('[data-prop="checkmark"]')).not.toBeNull();
    expect(container.querySelector('[data-effect="confetti"]')).not.toBeNull();
    expect(container.querySelector('[data-prop="test-tube"]')?.textContent).toContain("2");
    expect(container.textContent).toContain("tests passed");
    const failed: StoryCard = { ...CARD, testRuns: { passed: 1, failed: 2 } };
    renderAt((entry("result")?.from ?? 0) + 60, { card: failed, script: scriptFor(STORYBOARD, failed) });
    expect(container.querySelector('[data-prop="tombstone"]')).not.toBeNull();
    expect(container.querySelector('[data-effect="lightning"]')).not.toBeNull();
    expect(container.textContent).toContain("tests failed");
  });
  it("skips the code beat when the short has no scene", () => {
    const timeline = buildStoryTimeline(STORYBOARD, false);
    renderAt((timeline.entries[2]?.from ?? 0) + 5, { scene: null });
    expect(container.querySelector('[data-beat="result"]')).not.toBeNull();
    expect(container.querySelector('[data-prop="code-window"]')).toBeNull();
  });
});
describe("storyFacts", () => {
  it("takes the story numbers from the card", () => {
    expect(storyFacts(CARD)).toEqual({ files: 3, added: 40, removed: 6, steps: 5, turns: 2, testsPassed: 2, testsFailed: 0 });
    const listed = storyFacts({ ...CARD, totals: null });
    expect([listed.files, listed.added, listed.removed]).toEqual([3, 40, 6]);
  });
});
