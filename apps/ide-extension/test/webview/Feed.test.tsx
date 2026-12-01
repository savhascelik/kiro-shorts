// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../../src/shared/settings";
import type { StoryCard } from "../../src/shared/story";
import { Feed } from "../../src/webview/Feed";
import type { ShortEntry } from "../../src/webview/FeedItem";
import { timeAgo } from "../../src/webview/time-ago";
import { fitPlayer } from "../../src/webview/use-player-size";
import { installDomStubs, installFrameDriver } from "./dom-stubs";
import { CARDS, SHORT } from "./feed-fixtures";
vi.mock("../../src/webview/reel/use-story-code", () => ({ useStoryCode: () => null }));
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const posted: unknown[] = [];
vi.stubGlobal("acquireVsCodeApi", () => ({ postMessage: (message: unknown) => posted.push(message) }));
let container: HTMLDivElement;
let root: Root;
async function render(
  shorts: ReadonlyMap<string, ShortEntry> = new Map(),
  cards: StoryCard[] = CARDS,
  onSettings: () => void = () => undefined,
  restricted = false,
): Promise<void> {
  await act(async () =>
    root.render(
      <Feed cards={cards} shorts={shorts} settings={{ ...DEFAULT_SETTINGS }} restricted={restricted} onSettings={onSettings} />,
    ),
  );
}
const title = (): string | null | undefined => container.querySelector('[data-testid="story-title"]')?.textContent;
async function key(name: string): Promise<void> {
  await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true })));
}
async function wheel(deltaY: number): Promise<void> {
  const feed = container.querySelector('[role="region"]');
  await act(async () => feed?.dispatchEvent(new WheelEvent("wheel", { deltaY, bubbles: true })));
}
function labelled(label: string): HTMLButtonElement {
  const found = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (found === null) throw new Error(`no button ${label}`);
  return found;
}
beforeEach(() => {
  installDomStubs();
  posted.length = 0;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});
describe("Feed", () => {
  it("moves between stories with ArrowDown, the wheel and ArrowUp, asking for each short once", async () => {
    await render();
    expect(title()).toBe(CARDS[0]?.title);
    await key("ArrowDown");
    expect(title()).toBe(CARDS[1]?.title);
    await wheel(120);
    expect(title()).toBe(CARDS[2]?.title);
    await wheel(-120);
    expect(title()).toBe(CARDS[2]?.title);
    await key("ArrowDown");
    expect(title()).toBe(CARDS[2]?.title);
    await key("ArrowUp");
    await key("ArrowUp");
    expect(title()).toBe(CARDS[0]?.title);
    await key("End");
    expect(title()).toBe(CARDS[2]?.title);
    expect(posted).toEqual(CARDS.map((card) => ({ type: "openStory", id: card.id })));
  });
  it("opens the history drawer, ignores keys while open, closes on Escape and jumps on a click", async () => {
    await render();
    await act(async () => labelled("History").click());
    const drawer = () => container.querySelector('[role="dialog"][aria-label="History"]');
    expect(drawer()?.textContent).toContain(CARDS[2]?.title);
    await key("ArrowDown");
    expect(title()).toBe(CARDS[0]?.title);
    await key("Escape");
    expect(drawer()).toBeNull();
    await act(async () => labelled("History").click());
    await act(async () => drawer()?.querySelectorAll("button")[2]?.click());
    expect(drawer()).toBeNull();
    expect(title()).toBe(CARDS[2]?.title);
  });
  it("plays the short with the rail: go to the code moment's file and make the short", async () => {
    await render(new Map([[CARDS[0]?.id ?? "", { short: SHORT, writing: false }]]));
    expect(container.querySelector('[data-testid="reel-canvas"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="file-chip"]')?.textContent).toBe("recorder/event-record.ts +30 -4");
    expect(container.textContent).toContain("+2 files");
    await act(async () => labelled("Go to recorder/event-record.ts").click());
    expect(posted.at(-1)).toEqual({
      type: "openFile",
      storyId: CARDS[0]?.id,
      path: "apps/ide-extension/src/recorder/event-record.ts",
      line: 12,
    });
    await act(async () => labelled("Make short").click());
    expect(posted.at(-1)).toEqual({ type: "makeShort", id: CARDS[0]?.id });
    await act(async () => labelled("Mute").click());
    expect(labelled("Unmute").getAttribute("aria-pressed")).toBe("true");
    const text = container.textContent ?? "";
    expect(text).not.toContain(":\\");
    expect(text).not.toContain("<workflow_prompt>");
  });
  it("shows a poster with Make short when the story has no short, and the writing chip", async () => {
    await render(new Map([[CARDS[1]?.id ?? "", { short: null, writing: false }]]));
    await key("ArrowDown");
    expect(container.querySelector('[data-testid="poster"]')).not.toBeNull();
    expect(labelled("No code moment to open").disabled).toBe(true);
    await act(async () => [...container.querySelectorAll("button")].find((b) => b.textContent === "Make short")?.click());
    expect(posted.at(-1)).toEqual({ type: "makeShort", id: CARDS[1]?.id });
    await render(new Map([[CARDS[1]?.id ?? "", { short: null, writing: true }]]));
    expect(container.textContent).toContain("Writing the short with Kiro");
    expect(labelled("Writing the short").disabled).toBe(true);
  });
  it("asks again for the short of a story that grew, but not for one the host pushed", async () => {
    const first = CARDS[0] as StoryCard;
    const shorts = new Map([[first.id, { short: SHORT, writing: false }]]);
    await render(shorts);
    expect(posted).toEqual([]);
    await render(shorts, [{ ...first, endedAt: first.endedAt + 60_000 }, ...CARDS.slice(1)]);
    expect(posted).toEqual([{ type: "openStory", id: first.id }]);
  });
  it("has 44 px rail buttons with Open channel and Settings, and marks a short watched when it ends", async () => {
    const driver = installFrameDriver();
    const onSettings = vi.fn();
    await render(new Map([[CARDS[0]?.id ?? "", { short: SHORT, writing: false }]]), CARDS, onSettings);
    expect([labelled("Play").style.width, labelled("Play").style.height]).toEqual(["44px", "44px"]);
    expect(labelled("Settings").querySelector(".codicon-gear")?.getAttribute("style")).toContain("font-size: 22px");
    await act(async () => labelled("Open channel").click());
    expect(posted.at(-1)).toEqual({ type: "openChannel" });
    await act(async () => labelled("Settings").click());
    expect(onSettings).toHaveBeenCalledTimes(1);
    await act(async () => labelled("Play").click());
    await act(async () => driver.finish());
    expect(posted.at(-1)).toEqual({ type: "watched", id: CARDS[0]?.id });
  });
  it("posts narrateInChat from the rail, disabled while writing and in Restricted Mode", async () => {
    const id = CARDS[0]?.id ?? "";
    await render(new Map([[id, { short: SHORT, writing: false }]]));
    expect(labelled("Narrate in Kiro chat").querySelector(".codicon-comment-discussion")).not.toBeNull();
    await act(async () => labelled("Narrate in Kiro chat").click());
    expect(posted.at(-1)).toEqual({ type: "narrateInChat", id });
    await render(new Map([[id, { short: SHORT, writing: true }]]));
    expect(labelled("Narrate in Kiro chat").disabled).toBe(true);
    await render(new Map([[id, { short: SHORT, writing: false }]]), CARDS, () => undefined, true);
    expect(labelled("Narrate in Kiro chat").disabled).toBe(true);
  });
  it("offers Rewrite short for an AI short", async () => {
    await render(new Map(), [CARDS[2] as StoryCard]);
    expect(labelled("Rewrite short")).toBeDefined();
  });
});
describe("feed helpers", () => {
  it("fits a 9:16 player into the stage and words relative times", () => {
    expect(fitPlayer(300, 900)).toEqual({ width: 300, height: 533 });
    expect(fitPlayer(600, 320)).toEqual({ width: 180, height: 320 });
    expect(fitPlayer(0, 0)).toEqual({ width: 0, height: 0 });
    expect([timeAgo(0, 30_000), timeAgo(0, 300_000), timeAgo(0, 7_200_000), timeAgo(0, 172_800_000)]).toEqual([
      "just now",
      "5 min ago",
      "2 h ago",
      "2 d ago",
    ]);
  });
});
