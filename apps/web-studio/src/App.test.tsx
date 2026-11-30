// apps/web-studio/src/App.test.tsx
// Mount test: renders <App /> into a #root element with createRoot inside
// React's act(), proving the core-parser workspace import resolves and renders.
// Uses only react, react-dom/client, and vitest (no Testing Library).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CORE_PARSER_NAME, clampFrame } from "@kiro-shorts/core-parser";
import { App } from "./App";

declare global {
  // Tells React 19 this environment supports act(), silencing act warnings.
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("App mount", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    container.id = "root";
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("mounts into #root and renders text derived from core-parser", () => {
    act(() => {
      root.render(<App />);
    });

    expect(document.getElementById("root")).toBe(container);
    expect(container.querySelector("main")).not.toBeNull();
    expect(container.querySelector("h1")?.textContent).toBe("kiro-shorts studio");
    expect(container.querySelector("code")?.textContent).toBe(CORE_PARSER_NAME);
    expect(container.textContent).toContain(
      `clampFrame(42, 30) = ${clampFrame(42, 30)}`,
    );
    expect(container.textContent).toContain("clampFrame(42, 30) = 29");
  });

  it("leaves #root empty after unmount", () => {
    act(() => {
      root.render(<App />);
    });
    act(() => {
      root.unmount();
    });

    expect(container.childElementCount).toBe(0);
    // Recreate a root so afterEach's unmount has a live root to clean up.
    root = createRoot(container);
  });
});
