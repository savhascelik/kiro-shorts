// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, type Settings } from "../../src/shared/settings";
import { DEMO_TEXT, NEURAL_TEXT, SetupNeural } from "../../src/webview/SetupNeural";
declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const posted: unknown[] = [];
vi.mock("../../src/webview/vscode-api", () => ({ postToHost: (message: unknown) => void posted.push(message) }));
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  posted.length = 0;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
describe("SetupNeural", () => {
  it("is off by default, names the size, host and licence, and only edits the draft (nothing is posted)", () => {
    const drafts: Settings[] = [];
    act(() => root.render(<SetupNeural draft={DEFAULT_SETTINGS} onDraft={(draft) => drafts.push(draft)} />));
    const box = container.querySelector<HTMLInputElement>('input[aria-label="Neural English voice"]');
    expect(box?.checked).toBe(false);
    expect(container.textContent).toContain("Neural English voice (~90 MB)");
    expect(NEURAL_TEXT).toMatch(/90 MB.*huggingface\.co.*Apache-2\.0/);
    expect(NEURAL_TEXT).toMatch(/deletes the model/);
    act(() => box?.click());
    expect(drafts).toEqual([{ ...DEFAULT_SETTINGS, neuralVoice: true }]);
    expect(posted).toEqual([]);
  });
  it("offers Demo mode, which needs no download", () => {
    act(() => root.render(<SetupNeural draft={DEFAULT_SETTINGS} onDraft={() => undefined} />));
    expect(container.textContent).toContain(DEMO_TEXT);
    const demo = [...container.querySelectorAll("button")].find((button) => button.textContent === "Try demo mode");
    act(() => demo?.click());
    expect(posted).toEqual([{ type: "demo", on: true }]);
  });
});
