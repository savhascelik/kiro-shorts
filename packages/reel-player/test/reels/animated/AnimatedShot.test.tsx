// The interpreter draws a whole shot: identical markup for identical input,
// cues past the end of the beat left out, the title on the hook shot, stat
// props counting to the story numbers and the real code in the code window.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AnimatedShot, type AnimatedShotProps } from "../../../src/index";
import { BEAT, castCue, effectCue, FACTS, propCue, SCENE, SEED, shotOf } from "./animated-fixtures";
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
function props(overrides: Partial<AnimatedShotProps> = {}): AnimatedShotProps {
  return { shot: shotOf(), frame: 15, durationInFrames: BEAT, seed: SEED, narrator: "mad-scientist", facts: FACTS, title: null, scene: null, code: null, ...overrides };
}
function render(overrides: Partial<AnimatedShotProps> = {}): HTMLDivElement {
  act(() => root.render(<AnimatedShot {...props(overrides)} />));
  return container;
}
const CODE_SHOT = shotOf({
  set: "server-room",
  camera: { move: "static", from: 0, durationInFrames: 300 },
  cast: [castCue({ at: "right", action: "point", enter: "none" })],
  props: [propCue({ kind: "code-window", at: "center" })],
  effects: [effectCue({ kind: "glow" })],
});
describe("AnimatedShot", () => {
  it("gives identical markup for the same shot at the same frame", () => {
    for (const frame of [0, 15, 299]) {
      const markup = renderToStaticMarkup(<AnimatedShot {...props({ frame, title: "The lab", scene: SCENE, shot: CODE_SHOT })} />);
      expect(renderToStaticMarkup(<AnimatedShot {...props({ frame, title: "The lab", scene: SCENE, shot: CODE_SHOT })} />)).toBe(markup);
    }
    expect(renderToStaticMarkup(<AnimatedShot {...props({ frame: 15 })} />)).not.toBe(renderToStaticMarkup(<AnimatedShot {...props({ frame: 16 })} />));
  });
  it("draws the set, the cast, the props and the effects", () => {
    const el = render();
    expect(el.querySelector('[data-set="lab"]')).not.toBeNull();
    expect(el.querySelector('[data-cast="mad-scientist"]')).not.toBeNull();
    expect(el.querySelector('[data-prop="checkmark"]')).not.toBeNull();
    expect(el.querySelector('[data-effect="sparks"]')).not.toBeNull();
    expect(el.querySelector('[data-layer="camera"]')?.getAttribute("style")).toContain("scale(");
  });
  it("leaves out cues that start at or past the end of the beat", () => {
    const shot = shotOf({
      cast: [castCue({ from: 90 })],
      props: [propCue({ kind: "bug", from: 95 })],
      effects: [effectCue({ kind: "lightning", from: 90 })],
    });
    const el = render({ shot, durationInFrames: 90, frame: 89 });
    expect(el.querySelector("[data-cast]")).toBeNull();
    expect(el.querySelector("[data-prop]")).toBeNull();
    expect(el.querySelector("[data-effect]")).toBeNull();
    expect(el.querySelector('[data-set="lab"]')).not.toBeNull();
  });
  it("draws the title only when given and the headline of the shot", () => {
    expect(render().querySelector('[data-testid="shot-title"]')).toBeNull();
    const el = render({ title: "The recorder learns test outcomes", shot: shotOf({ headline: "It lives" }) });
    expect(el.querySelector('[data-testid="shot-title"]')?.textContent).toBe("The recorder learns test outcomes");
    expect(el.querySelector('[data-testid="shot-headline"]')?.textContent).toBe("It lives");
  });
  it("counts a stat counter up to the story number", () => {
    expect(render({ frame: 10 }).querySelector('[data-testid="stat-value"]')?.textContent).toBe("0");
    expect(render({ frame: 40 }).querySelector('[data-testid="stat-value"]')?.textContent).toBe(String(FACTS.added));
  });
  it("shows the scene's code in the code window without the scene narration", () => {
    const el = render({ shot: CODE_SHOT, scene: SCENE, frame: 200 });
    const window = el.querySelector('[data-prop="code-window"]');
    expect(window).not.toBeNull();
    expect(window?.querySelector('[data-testid="code-path"]')?.textContent).toBe(SCENE.path);
    expect(window?.querySelector('[data-testid="window-chrome"]')).not.toBeNull();
    for (const line of SCENE.after?.code ?? []) expect(window?.textContent).toContain(line);
    expect(SCENE.after?.code.length).toBe(2);
    expect(el.textContent).not.toContain("Scene narration");
    expect(el.querySelector('[data-cast="mad-scientist"]')).not.toBeNull();
  });
  it("draws no code window when the short has no scene", () => {
    const el = render({ shot: CODE_SHOT, scene: null });
    expect(el.querySelector('[data-prop="code-window"]')).toBeNull();
    expect(el.querySelector('[data-cast="mad-scientist"]')).not.toBeNull();
  });
});
