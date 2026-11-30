// Clickable after-side gutter numbers: only inside a CodeLineClickContext
// provider and only when the Scene has a path.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Scene } from "@kiro-shorts/core-parser";
import { CodeLineClickContext } from "../../src/reels/code-line-context";
import { SceneView } from "../../src/reels/SceneView";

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

const SCENE: Scene = {
  kind: "code",
  durationInFrames: 90,
  path: "src/app.ts",
  language: "typescript",
  before: { code: ["a"], startLine: 4 },
  after: { code: ["b", "c"], startLine: 7 },
};

function afterNumbers(): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('[data-gutter-side="after"]'));
}

describe("CodeLineClickContext", () => {
  it("calls the handler with the path and line number of an after-side number", () => {
    const handler = vi.fn();
    act(() =>
      root.render(
        <CodeLineClickContext.Provider value={handler}>
          <SceneView scene={SCENE} frame={89} />
        </CodeLineClickContext.Provider>,
      ),
    );
    const numbers = afterNumbers();
    expect(numbers.map((span) => span.textContent)).toEqual(["7", "8"]);
    expect(numbers[1]?.title).toBe("Open line 8");
    expect(numbers[1]?.style.cursor).toBe("pointer");
    act(() => numbers[1]?.click());
    expect(handler).toHaveBeenCalledWith("src/app.ts", 8);
  });

  it("leaves before-side numbers plain", () => {
    const handler = vi.fn();
    act(() =>
      root.render(
        <CodeLineClickContext.Provider value={handler}>
          <SceneView scene={SCENE} frame={0} />
        </CodeLineClickContext.Provider>,
      ),
    );
    const before = container.querySelector<HTMLElement>('[data-gutter-side="before"]');
    expect(before?.title).toBe("");
    act(() => before?.click());
    expect(handler).not.toHaveBeenCalled();
  });

  it("keeps numbers plain without a provider or without a path", () => {
    act(() => root.render(<SceneView scene={SCENE} frame={89} />));
    expect(afterNumbers().every((span) => span.title === "" && span.style.cursor === "")).toBe(true);
    const handler = vi.fn();
    const { path: _path, ...noPath } = SCENE;
    act(() =>
      root.render(
        <CodeLineClickContext.Provider value={handler}>
          <SceneView scene={noPath} frame={89} />
        </CodeLineClickContext.Provider>,
      ),
    );
    act(() => afterNumbers()[0]?.click());
    expect(handler).not.toHaveBeenCalled();
  });
});
