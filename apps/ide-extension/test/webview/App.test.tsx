// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/webview/App";
import { installDomStubs } from "./dom-stubs";
import { CARDS, READY_STATE, SHORT, STATE } from "./feed-fixtures";
vi.mock("../../src/webview/reel/use-story-code", () => ({ useStoryCode: () => null }));
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const posted: unknown[] = [];
vi.stubGlobal("acquireVsCodeApi", () => ({ postMessage: (message: unknown) => posted.push(message) }));
let container: HTMLDivElement;
let root: Root;
async function hostSends(data: unknown): Promise<void> {
  await act(async () => {
    window.dispatchEvent(new MessageEvent("message", { data }));
  });
}
function button(label: string): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].find((element) => element.textContent === label);
  if (found === undefined) throw new Error(`no button ${label}`);
  return found;
}
async function click(label: string): Promise<void> {
  await act(async () => button(label).click());
}
beforeEach(async () => {
  installDomStubs();
  posted.length = 0;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<App />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});
describe("App", () => {
  it("posts ready on mount and renders nothing before the state", () => {
    expect(posted).toEqual([{ type: "ready" }]);
    expect(container.textContent).toBe("");
  });
  it("shows the setup screen first and posts nothing but the CLI check until Save", async () => {
    await hostSends({ type: "state", state: STATE });
    await hostSends({ type: "stories", stories: CARDS });
    expect(container.querySelector('[aria-label="Kiro Shorts setup"]')).not.toBeNull();
    expect(container.textContent).toContain(STATE.paths.globalHook);
    expect(posted).toEqual([{ type: "ready" }, { type: "checkNarrator" }]);
    await click("Save and start recording");
    expect(posted.at(-1)).toEqual({ type: "saveSetup", settings: STATE.settings, scope: "global" });
  });
  it("keeps the setup screen open when the save reports an error", async () => {
    await hostSends({ type: "state", state: STATE });
    await click("Save and start recording");
    await hostSends({ type: "state", state: { ...STATE, setupError: "Kiro Shorts: nope" } });
    expect(container.querySelector('[role="alert"]')?.textContent).toBe("Kiro Shorts: nope");
    await hostSends({ type: "state", state: READY_STATE });
    expect(container.querySelector('[aria-label="Kiro Shorts setup"]')).toBeNull();
  });
  it("shows the feed once setup is done and asks for the first story's short", async () => {
    await hostSends({ type: "state", state: READY_STATE });
    await hostSends({ type: "stories", stories: CARDS });
    expect(container.querySelector('[data-testid="story-title"]')?.textContent).toBe(CARDS[0]?.title);
    expect(posted.at(-1)).toEqual({ type: "openStory", id: CARDS[0]?.id });
    await hostSends({ type: "short", storyId: CARDS[0]?.id, short: SHORT, writing: false });
    expect(container.querySelector('[data-testid="reel-canvas"]')).not.toBeNull();
    const text = container.textContent ?? "";
    expect(text).not.toContain(":\\");
    expect(text).not.toContain("<workflow_prompt>");
  });
  it("reopens the setup screen from the gear's showSettings, with Cancel back to the feed", async () => {
    await hostSends({ type: "state", state: READY_STATE });
    await hostSends({ type: "stories", stories: CARDS });
    await hostSends({ type: "showSettings" });
    expect(container.querySelector('[aria-label="Kiro Shorts setup"]')).not.toBeNull();
    expect(button("Save").textContent).toBe("Save");
    await click("Cancel");
    expect(container.querySelector('[data-testid="story-title"]')).not.toBeNull();
  });
  it("opens its setup screen from the top bar's Settings button and the channel from Open channel", async () => {
    await hostSends({ type: "state", state: READY_STATE });
    await hostSends({ type: "stories", stories: CARDS });
    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Open channel"]')?.click());
    expect(posted.at(-1)).toEqual({ type: "openChannel" });
    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Settings"]')?.click());
    expect(container.querySelector('[aria-label="Kiro Shorts setup"]')).not.toBeNull();
  });
  it("shows a New short cue at the top of the open feed and opens that story from it", async () => {
    await hostSends({ type: "state", state: READY_STATE });
    await hostSends({ type: "stories", stories: CARDS });
    const cue = () => container.querySelector('[data-testid="new-short-cue"]');
    await hostSends({ type: "newShort", id: CARDS[0]?.id });
    expect(cue()).toBeNull();
    await hostSends({ type: "newShort", id: CARDS[2]?.id });
    expect(cue()?.textContent).toContain("New short: History drawer");
    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Open new short: History drawer"]')?.click());
    expect(container.querySelector('[data-testid="story-title"]')?.textContent).toBe("History drawer");
    expect(cue()).toBeNull();
    await hostSends({ type: "newShort", id: CARDS[1]?.id });
    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Dismiss new shorts"]')?.click());
    expect(cue()).toBeNull();
  });
  it("keeps the host's starred ids and shows the active short as starred", async () => {
    await hostSends({ type: "state", state: READY_STATE });
    await hostSends({ type: "stories", stories: CARDS });
    await hostSends({ type: "short", storyId: CARDS[0]?.id, short: SHORT, writing: false });
    expect(container.querySelector('button[aria-label="Star short"]')).not.toBeNull();
    await hostSends({ type: "starred", ids: [CARDS[0]?.id] });
    expect(container.querySelector('button[aria-label="Unstar short"]')?.getAttribute("aria-pressed")).toBe("true");
  });
  it("explains an empty feed and opens the settings from it", async () => {
    await hostSends({ type: "state", state: { ...READY_STATE, recording: "off" } });
    await hostSends({ type: "stories", stories: [] });
    expect(container.textContent).toContain("Recording is off");
    await click("Open settings");
    expect(container.querySelector('[aria-label="Kiro Shorts setup"]')).not.toBeNull();
  });
  it("says the stories are being read until the first cards, then when nothing is worth a short or shorts are off", async () => {
    await hostSends({ type: "state", state: READY_STATE });
    expect(container.textContent).toContain("Reading your stories");
    expect(container.textContent).not.toContain("Nothing worth a short yet");
    await hostSends({ type: "stories", stories: [] });
    expect(container.textContent).toContain("Nothing worth a short yet");
    await hostSends({ type: "stories", stories: CARDS });
    await hostSends({ type: "state", state: { ...READY_STATE, settings: { ...READY_STATE.settings, shorts: "off" } } });
    expect(container.textContent).toContain("Shorts are off");
  });
  it("ignores messages that fail the host-message guard", async () => {
    await hostSends({ type: "state", state: READY_STATE });
    await hostSends({ type: "stories", stories: [] });
    await hostSends({ type: "stories", stories: [{ id: "x" }] });
    await hostSends({ type: "episodes", episodes: [] });
    await hostSends({ type: "state", state: { ...READY_STATE, onboarding: "full", setupDone: "yes" } });
    expect(container.textContent).toContain("Nothing worth a short yet");
  });
});
