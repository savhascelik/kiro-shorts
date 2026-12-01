// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Episode } from "../../src/shared/episode";
import type { EpisodeReel } from "../../src/shared/episode-reel";
import { EpisodeDetail, playerWidth } from "../../src/webview/EpisodeDetail";
import { NO_VOICE_TITLE } from "../../src/webview/ReelControls";
import { DAVID, installDomStubs, installSpeech, TOLGA, type FakeSpeech } from "./dom-stubs";
vi.mock("../../src/webview/reel/use-episode-code", () => ({ useEpisodeCode: () => null }));
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const posted: unknown[] = [];
let saved: unknown;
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
  tools: [{ name: "fsWrite", count: 1 }],
  files: [],
  treeStart: null,
  treeEnd: null,
  changes: [{ status: "M", path: "src/theme.ts" }],
  eventCount: 3,
};
const REEL: EpisodeReel = {
  scenes: [
    {
      kind: "code",
      durationInFrames: 90,
      path: "src/theme.ts",
      language: "typescript",
      before: { code: ["a"], startLine: 1 },
      after: { code: ["a", "b"], startLine: 1 },
    },
  ],
  files: [{ status: "M", path: "src/theme.ts", line: 2, added: 1, removed: 0 }],
};
let container: HTMLDivElement;
let root: Root;
let speech: FakeSpeech;
function setup(voices = [TOLGA, DAVID]): void {
  installDomStubs();
  speech = installSpeech(voices);
  vi.stubGlobal("acquireVsCodeApi", () => ({
    postMessage: (message: unknown) => posted.push(message),
    getState: () => saved,
    setState: (state: unknown) => {
      saved = state;
    },
  }));
}
async function render(reel: EpisodeReel | null | undefined = REEL): Promise<void> {
  await act(async () => root.render(<EpisodeDetail episode={EPISODE} reel={reel} folder={null} onBack={() => undefined} />));
}
function byLabel(label: string): HTMLElement {
  const found = container.querySelector<HTMLElement>(`[aria-label="${label}"]`);
  if (found === null) throw new Error(`no element labelled ${label}`);
  return found;
}
async function seek(frame: number): Promise<void> {
  const input = byLabel("Seek") as HTMLInputElement;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    setValue?.call(input, String(frame));
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
beforeEach(() => {
  posted.length = 0;
  saved = undefined;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
describe("EpisodeDetail", () => {
  it("sizes the player to the container, capped by the viewport height", () => {
    expect(playerWidth(300, 1000)).toBe(300);
    expect(playerWidth(600, 800)).toBe(360);
    expect(playerWidth(0, 800)).toBe(0);
  });
  it("renders the heading, codicon controls and changed files with line and counts", async () => {
    setup();
    await render();
    expect(container.querySelector("h2")?.textContent).toBe("Add a dark mode toggle");
    expect(container.querySelector(".codicon-arrow-left")).not.toBeNull();
    expect(container.querySelector(".codicon-play")).not.toBeNull();
    expect(container.textContent).toContain("line 2");
    expect(container.textContent).toContain("+1 -0");
  });
  it("opens the file at its first changed line from a row and from a gutter line number", async () => {
    setup();
    await render();
    await act(async () => container.querySelector<HTMLButtonElement>('button[title^="Open src/theme.ts"]')?.click());
    await seek(320);
    const gutter = container.querySelector<HTMLElement>('[title="Open line 2"]');
    expect(gutter).not.toBeNull();
    await act(async () => gutter?.click());
    expect(posted).toEqual([
      { type: "openFile", episodeId: "100-s1", path: "src/theme.ts", line: 2 },
      { type: "openFile", episodeId: "100-s1", path: "src/theme.ts", line: 2 },
    ]);
  });
  it("disables the voice button when no local English voice exists", async () => {
    setup([TOLGA, { ...DAVID, localService: false }]);
    await render();
    const voice = byLabel("Turn narration on") as HTMLButtonElement;
    expect(voice.disabled).toBe(true);
    expect(voice.title).toBe(NO_VOICE_TITLE);
  });
  it("reads the entry narration in the English voice on play, remembers the choice, and stops on pause", async () => {
    setup();
    await render();
    await act(async () => byLabel("Turn narration on").click());
    expect(saved).toEqual({ voiceOn: true });
    await act(async () => byLabel("Play").click());
    expect(speech.spoken).toEqual([{ text: "Prompt: Add a dark mode toggle.", lang: "en-US", voice: DAVID }]);
    const cancels = speech.cancels;
    await act(async () => byLabel("Pause").click());
    expect(speech.cancels).toBeGreaterThan(cancels);
  });
  it("stays silent while the voice is off", async () => {
    setup();
    await render();
    await act(async () => byLabel("Play").click());
    expect(speech.spoken).toEqual([]);
  });
  it("still plays the prompt and activity when the changes could not be read", async () => {
    setup();
    await render(null);
    expect(container.textContent).toContain("could not be read");
    expect(container.textContent).toContain("src/theme.ts");
  });
});
