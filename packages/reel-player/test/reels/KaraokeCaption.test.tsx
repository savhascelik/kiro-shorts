// Karaoke caption: the whole line is always shown, and later frames light
// more words. The persona name tag follows Caption.tsx.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KaraokeCaption } from "../../src/reels/KaraokeCaption";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const TEXT = "The tests passed and the crypt is quiet again.";

function render(frame: number, persona?: "ghost"): HTMLDivElement {
  act(() => {
    root.render(<KaraokeCaption text={TEXT} frame={frame} durationInFrames={150} persona={persona} />);
  });
  return container;
}

const lit = (el: HTMLElement) =>
  el.querySelectorAll('[data-word-state="spoken"], [data-word-state="active"]').length;

describe("KaraokeCaption", () => {
  it("shows the full text at every frame", () => {
    expect(render(0).querySelector('[data-testid="karaoke-caption"]')?.textContent).toContain(TEXT);
    expect(render(140).textContent).toContain(TEXT);
  });

  it("lights no word before the lead-in and more words at later frames", () => {
    expect(lit(render(0))).toBe(0);
    const early = lit(render(30));
    const late = lit(render(110));
    expect(early).toBeGreaterThan(0);
    expect(late).toBeGreaterThan(early);
    expect(lit(render(149))).toBe(TEXT.split(" ").length);
  });

  it("marks exactly one active word once speaking starts", () => {
    expect(render(60).querySelectorAll('[data-word-state="active"]')).toHaveLength(1);
  });

  it("shows the persona name tag only with a persona", () => {
    expect(render(10).querySelector('[data-testid="caption-persona"]')).toBeNull();
    expect(render(10, "ghost").querySelector('[data-testid="caption-persona"]')?.textContent).toBe(
      "Ghost of Commits Past",
    );
  });
});
