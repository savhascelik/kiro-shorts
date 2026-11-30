// Sanity renders for code Scenes (Requirements 8.1, 8.3, 8.7, 8.8): tokenized
// transition at the start and end, and the plain fallback with verbatim text.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Scene } from "@kiro-shorts/core-parser";
import { layoutTokens } from "../../src/reels/code-layout";
import type { PreparedCodeScene } from "../../src/reels/prepare-code";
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

const scene: Scene = {
  kind: "code",
  durationInFrames: 90,
  path: "src/config.ts",
  language: "typescript",
  before: { code: ["const key = 1;"], startLine: 10 },
  after: { code: ["\tconst key = \"[REDACTED]\";", "export {};"], startLine: 20 },
};

/** Hand-built tokens prepared code: one shared key, others enter/leave. */
const tokens: PreparedCodeScene = {
  kind: "tokens",
  lang: "typescript",
  before: [{ line: 0, number: 10, text: "const key = 1;" }],
  after: [
    { line: 0, number: 20, text: "\tconst key = \"[REDACTED]\";" },
    { line: 1, number: 21, text: "export {};" },
  ],
  from: layoutTokens([
    { key: "a", content: "const key = ", color: "#ff7b72" },
    { key: "b", content: "1;" },
  ]),
  to: layoutTokens([
    { key: "t", content: "\t" },
    { key: "a", content: "const key = ", color: "#ff7b72" },
    { key: "c", content: "\"[REDACTED]\";\nexport {};" },
  ]),
  maxColumns: 30,
  maxLines: 2,
};

function render(frame: number, code?: PreparedCodeScene): HTMLDivElement {
  act(() => root.render(<SceneView scene={scene} frame={frame} code={code} />));
  return container;
}

function gutter(el: HTMLElement): string[] {
  return Array.from(el.querySelectorAll('[data-testid="code-gutter"] span'), (s) => s.textContent ?? "");
}

describe("CodeTransition", () => {
  it("shows the path and the before step at frame 0", () => {
    const el = render(0, tokens);
    expect(el.querySelector('[data-testid="code-path"]')?.textContent).toBe("src/config.ts");
    expect(el.querySelector('[data-testid="code-transition"]')?.textContent).toBe("const key = 1;");
    expect(gutter(el)).toEqual(["10"]);
  });

  it("holds the after step verbatim in the final third", () => {
    const el = render(89, tokens);
    const area = el.querySelector('[data-testid="code-transition"]');
    expect(area?.textContent).toBe("\tconst key = \"[REDACTED]\";export {};");
    expect(gutter(el)).toEqual(["20", "21"]);
    const span = area?.querySelector<HTMLElement>('[data-segment-key="a#0"]');
    expect(span?.style.left).toBe("4ch");
  });
});

describe("PlainCode", () => {
  it("falls back to plain text when no prepared code is given", () => {
    expect(render(0).querySelector('[data-testid="plain-code"]')?.textContent).toBe("const key = 1;");
    const pre = render(89).querySelector('[data-testid="plain-code"]');
    expect(pre?.textContent).toBe("\tconst key = \"[REDACTED]\";\nexport {};");
    expect(gutter(container)).toEqual(["20", "21"]);
  });
});
