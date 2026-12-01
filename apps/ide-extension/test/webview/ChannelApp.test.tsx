// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChannelEntry } from "../../src/shared/channel";
import { ChannelApp } from "../../src/webview/channel/ChannelApp";
import { formatDuration } from "../../src/webview/channel/ChannelCard";
import { buildStoryTimeline } from "../../src/webview/reel/story-timeline";
import { installDomStubs, installFrameDriver } from "./dom-stubs";
import { READY_STATE, SHORT } from "./feed-fixtures";
import { CARD, STORYBOARD, scriptFor } from "./story-fixtures";
vi.mock("../../src/webview/reel/use-story-code", () => ({ useStoryCode: () => null }));
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const posted: unknown[] = [];
vi.stubGlobal("acquireVsCodeApi", () => ({ postMessage: (message: unknown) => posted.push(message) }));
const ENTRIES: ChannelEntry[] = [
  { card: CARD, storyboard: STORYBOARD, script: scriptFor(STORYBOARD), hasScene: true, folder: "work", here: true, watched: false, local: true },
  {
    card: { ...CARD, id: "300-s3", title: "Setup screen in one page", endedAt: 800, narrator: "ai" },
    storyboard: { ...STORYBOARD, storyId: "300-s3", source: "ai", model: "auto", fallbackReason: null, language: "tr" },
    script: scriptFor({ ...STORYBOARD, storyId: "300-s3" }),
    hasScene: false,
    folder: "work",
    here: true,
    watched: true,
    local: true,
  },
  {
    card: { ...CARD, id: "900-s9", title: "A short from another window", endedAt: 700 },
    storyboard: { ...STORYBOARD, storyId: "900-s9" },
    script: scriptFor({ ...STORYBOARD, storyId: "900-s9" }),
    hasScene: false,
    folder: "other-repo",
    here: false,
    watched: false,
    local: false,
  },
];
let container: HTMLDivElement;
let root: Root;
async function hostSends(data: unknown): Promise<void> {
  await act(async () => window.dispatchEvent(new MessageEvent("message", { data })));
}
function labelled(label: string): HTMLButtonElement {
  const found = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (found === null) throw new Error(`no button ${label}`);
  return found;
}
function byText(label: string): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].find((element) => element.textContent === label);
  if (found === undefined) throw new Error(`no button ${label}`);
  return found;
}
const click = (button: HTMLButtonElement): Promise<void> => act(async () => button.click());
const titles = (): (string | null)[] =>
  [...container.querySelectorAll('[data-testid="channel-title"]')].map((element) => element.textContent);
const badges = (): (string | null)[] => [...container.querySelectorAll('[data-testid="badges"]')].map((element) => element.textContent);
const playerTitle = (): string | null | undefined => container.querySelector('[data-testid="story-title"]')?.textContent;
async function openChannel(): Promise<void> {
  await hostSends({ type: "state", state: READY_STATE });
  await hostSends({ type: "channel", entries: ENTRIES });
}
beforeEach(async () => {
  installDomStubs();
  posted.length = 0;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<ChannelApp />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});
describe("ChannelApp", () => {
  it("posts ready and waits for the state and the entries", async () => {
    expect(posted).toEqual([{ type: "ready" }]);
    expect(container.textContent).toContain("Loading the channel");
    await openChannel();
    expect(titles()).toHaveLength(2);
  });
  it("switches between this workspace's shorts and all windows", async () => {
    await openChannel();
    expect(byText("This workspace").getAttribute("aria-pressed")).toBe("true");
    expect(titles()).toEqual([CARD.title, "Setup screen in one page"]);
    expect(container.textContent).not.toContain("other-repo");
    await click(byText("All windows"));
    expect(byText("All windows").getAttribute("aria-pressed")).toBe("true");
    expect(titles()).toEqual([CARD.title, "Setup screen in one page", "A short from another window"]);
    expect(badges()[2]).toContain("other-repo");
    await hostSends({ type: "channel", entries: [ENTRIES[2]] });
    await click(byText("This workspace"));
    expect(container.textContent).toContain("No shorts of this workspace yet.");
    expect(byText("Play all").disabled).toBe(true);
  });
  it("shows watched or new, AI or template, the language and the duration on each card", async () => {
    await openChannel();
    const [first, second] = badges();
    const minutes = (hasScene: boolean) =>
      formatDuration(buildStoryTimeline({ ...STORYBOARD, language: "en" }, hasScene).durationInFrames);
    expect(first).toBe(`NewTemplateEN${minutes(true)}`);
    expect(second).toBe(`WatchedAITR${minutes(false)}`);
    expect(formatDuration(1845)).toBe("1:02");
    expect(container.querySelectorAll('[data-testid="reel-canvas"]')).toHaveLength(2);
  });
  it("plays all from the first entry, marks a short watched when it ends and plays the next", async () => {
    const driver = installFrameDriver();
    await openChannel();
    await click(byText("Play all"));
    expect(playerTitle()).toBe(CARD.title);
    expect(posted.at(-1)).toEqual({ type: "openStory", id: CARD.id });
    await hostSends({ type: "short", storyId: CARD.id, short: SHORT, writing: false });
    expect(container.querySelector('[aria-label="Channel player"] [data-testid="reel-canvas"]')).not.toBeNull();
    expect(container.querySelector('button[aria-label="Open channel"]')).toBeNull();
    await click(labelled("Settings"));
    expect(posted.at(-1)).toEqual({ type: "openSettings" });
    await click(labelled("Play"));
    await act(async () => driver.finish());
    expect(posted.slice(-2)).toEqual([
      { type: "watched", id: CARD.id },
      { type: "openStory", id: "300-s3" },
    ]);
    expect(playerTitle()).toBe("Setup screen in one page");
    await click(labelled("Next"));
    expect(titles()).toEqual([CARD.title, "Setup screen in one page"]);
  });
  it("moves to the next and previous short on the mouse wheel during Play all", async () => {
    await openChannel();
    await click(byText("Play all"));
    expect(playerTitle()).toBe(CARD.title);
    const stage = container.querySelector('[aria-label="Channel player"]');
    const wheel = (deltaY: number) => act(async () => stage?.dispatchEvent(new WheelEvent("wheel", { deltaY, bubbles: true })));
    const now = vi.spyOn(Date, "now").mockReturnValue(10_000);
    await wheel(120);
    expect(playerTitle()).toBe("Setup screen in one page");
    await wheel(120);
    expect(playerTitle()).toBe("Setup screen in one page");
    now.mockReturnValue(20_000);
    await wheel(-120);
    expect(playerTitle()).toBe(CARD.title);
  });
  it("hides the story actions for a short of another window", async () => {
    await openChannel();
    await click(byText("All windows"));
    await click(labelled("Play A short from another window"));
    await hostSends({ type: "short", storyId: "900-s9", short: { ...SHORT, storyboard: { ...SHORT.storyboard, storyId: "900-s9" } }, writing: false });
    const rail = container.querySelector('[role="toolbar"][aria-label="Short actions"]');
    const labels = [...(rail?.querySelectorAll("button") ?? [])].map((button) => button.getAttribute("aria-label"));
    expect(labels.some((label) => label?.startsWith("Go to") || label === "No code moment to open")).toBe(false);
    expect(labels).not.toContain("Make short");
    expect(labels).not.toContain("Narrate in Kiro chat");
    expect(labels).toContain("Play");
    await click(labelled("Previous"));
    const local = container.querySelector('[role="toolbar"][aria-label="Short actions"]');
    expect(local?.querySelector('button[aria-label="Narrate in Kiro chat"]')).not.toBeNull();
  });
  it("plays from a clicked card and returns to the grid on Escape", async () => {
    await openChannel();
    await click(labelled("Play Setup screen in one page"));
    expect(playerTitle()).toBe("Setup screen in one page");
    expect(labelled("Previous").disabled).toBe(false);
    await click(labelled("Previous"));
    expect(playerTitle()).toBe(CARD.title);
    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(titles()).toHaveLength(2);
  });
  it("falls back to the maximized theater layout when fullscreen is not enabled", async () => {
    await openChannel();
    await click(byText("Play all"));
    expect(document.fullscreenEnabled).toBeFalsy();
    await click(labelled("Fullscreen"));
    expect(posted.at(-1)).toEqual({ type: "fullscreen", on: true });
    const stage = container.querySelector<HTMLElement>('[aria-label="Channel player"]');
    expect(stage?.style.position).toBe("fixed");
    await hostSends({ type: "layout", fullscreen: true });
    await click(labelled("Exit fullscreen"));
    expect(posted.at(-1)).toEqual({ type: "fullscreen", on: false });
    expect(stage?.style.position).toBe("");
  });
});
