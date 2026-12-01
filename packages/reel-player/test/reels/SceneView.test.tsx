// Scene_View component tests (Requirements 7.4–7.11, 13.3). Renders each
// non-code Scene kind with createRoot + act and checks that the expected
// fields render, absent optional fields are omitted, the narration caption
// renders, and the task progress text matches the progressbar values.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Scene } from "@kiro-shorts/core-parser";
import { SceneView } from "../../src/reels/SceneView";

declare global {
  // Tells React 19 this environment supports act(), silencing act warnings.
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
  act(() => {
    root.unmount();
  });
  container.remove();
});

/** Renders one Scene at local frame 0 and returns the container. */
function renderScene(scene: Scene, frame = 0): HTMLDivElement {
  act(() => {
    root.render(<SceneView scene={scene} frame={frame} />);
  });
  return container;
}

/** Text of every <p> element inside the rendered Scene. */
function paragraphs(el: HTMLElement): string[] {
  return Array.from(el.querySelectorAll("p"), (p) => p.textContent ?? "");
}

/** Map of `<dt>` label to `<dd>` text inside the rendered Scene. */
function fields(el: HTMLElement): Record<string, string> {
  const out: Record<string, string> = {};
  for (const dt of Array.from(el.querySelectorAll("dt"))) {
    out[dt.textContent ?? ""] = dt.nextElementSibling?.textContent ?? "";
  }
  return out;
}

describe("SceneView: problem and result", () => {
  it.each(["problem", "result"] as const)("renders the %s title and text", (kind) => {
    const el = renderScene({ kind, durationInFrames: 60, title: `${kind} title`, text: `${kind} text` });
    expect(el.querySelector(`[data-scene-kind="${kind}"]`)).not.toBeNull();
    expect(el.querySelector("h2")?.textContent).toBe(`${kind} title`);
    expect(paragraphs(el)).toContain(`${kind} text`);
  });

  it("omits the title heading when title is absent", () => {
    const el = renderScene({ kind: "problem", durationInFrames: 60, text: "only text" });
    expect(el.querySelector("h2")).toBeNull();
    expect(paragraphs(el)).toContain("only text");
  });
});

describe("SceneView: requirement", () => {
  it("renders the title and each criterion as a list item", () => {
    const criteria = ["WHEN a, THE system SHALL b", "IF c, THEN d", "THE e SHALL f"];
    const el = renderScene({ kind: "requirement", durationInFrames: 90, title: "Req 1", criteria });
    expect(el.querySelector("h2")?.textContent).toBe("Req 1");
    const items = Array.from(el.querySelectorAll("li"), (li) => li.textContent);
    expect(items).toEqual(criteria);
  });

  it("omits the list when criteria is absent", () => {
    const el = renderScene({ kind: "requirement", durationInFrames: 90, title: "Req 1" });
    expect(el.querySelector("ul")).toBeNull();
  });
});

describe("SceneView: task-progress", () => {
  function progress(el: HTMLElement) {
    const bar = el.querySelector('[role="progressbar"]');
    const fill = el.querySelector<HTMLElement>('[data-testid="progress-fill"]');
    return { bar, fill };
  }

  it("renders matching text and progressbar values", () => {
    const el = renderScene({ kind: "task-progress", durationInFrames: 60, completedTasks: 3, totalTasks: 4 });
    expect(paragraphs(el)).toContain("3 / 4 tasks");
    const { bar, fill } = progress(el);
    expect(bar?.getAttribute("aria-valuenow")).toBe("3");
    expect(bar?.getAttribute("aria-valuemin")).toBe("0");
    expect(bar?.getAttribute("aria-valuemax")).toBe("4");
    expect(fill?.style.width).toBe("75%");
  });

  it("renders 0 / 0 tasks with an empty fill when totalTasks is 0", () => {
    const el = renderScene({ kind: "task-progress", durationInFrames: 60, completedTasks: 0, totalTasks: 0 });
    expect(paragraphs(el)).toContain("0 / 0 tasks");
    const { bar, fill } = progress(el);
    expect(bar?.getAttribute("aria-valuenow")).toBe("0");
    expect(bar?.getAttribute("aria-valuemax")).toBe("0");
    expect(fill?.style.width).toBe("0%");
  });

  it("omits the progress block when the counts are absent", () => {
    const el = renderScene({ kind: "task-progress", durationInFrames: 60, title: "Tasks" });
    expect(progress(el).bar).toBeNull();
    expect(el.textContent).not.toContain("tasks");
  });
});

describe("SceneView: steering", () => {
  it("renders title, summary, inclusion, and fileMatchPattern", () => {
    const el = renderScene({
      kind: "steering",
      durationInFrames: 60,
      title: "reel-rendering",
      summary: "Rules for reels",
      inclusion: "fileMatch",
      fileMatchPattern: "apps/web-studio/src/reels/**",
    });
    expect(el.querySelector("h2")?.textContent).toBe("reel-rendering");
    expect(paragraphs(el)).toContain("Rules for reels");
    expect(fields(el)).toEqual({
      INCLUSION: "fileMatch",
      "FILE MATCH": "apps/web-studio/src/reels/**",
    });
  });

  it("omits fileMatchPattern when absent", () => {
    const el = renderScene({
      kind: "steering",
      durationInFrames: 60,
      title: "tech",
      summary: "Stack",
      inclusion: "always",
    });
    expect(fields(el)).toEqual({ INCLUSION: "always" });
    expect(el.querySelector("code")).toBeNull();
  });
});

describe("SceneView: agent", () => {
  it("renders the title and summary", () => {
    const el = renderScene({
      kind: "agent",
      durationInFrames: 60,
      title: "reel-director",
      summary: "Writes storyboards",
    });
    expect(el.querySelector("h2")?.textContent).toBe("reel-director");
    expect(paragraphs(el)).toContain("Writes storyboards");
  });
});

describe("SceneView: hook", () => {
  it("renders title, trigger, matcher, actionType, and command", () => {
    const el = renderScene({
      kind: "hook",
      durationInFrames: 60,
      title: "lint-on-save",
      trigger: "PostFileSave",
      matcher: "\\.ts$",
      actionType: "command",
      command: "pnpm lint",
    });
    expect(el.querySelector("h2")?.textContent).toBe("lint-on-save");
    expect(fields(el)).toEqual({ TRIGGER: "PostFileSave", MATCHER: "\\.ts$", ACTION: "command" });
    expect(el.querySelector("pre")?.textContent).toBe("pnpm lint");
  });

  it("renders the prompt and omits matcher when absent", () => {
    const el = renderScene({
      kind: "hook",
      durationInFrames: 60,
      title: "review",
      trigger: "Stop",
      actionType: "agent",
      prompt: "Review the diff",
    });
    expect(fields(el)).toEqual({ TRIGGER: "Stop", ACTION: "agent" });
    expect(el.querySelector("pre")).toBeNull();
    expect(paragraphs(el)).toContain("Review the diff");
  });
});

describe("SceneView: narration caption", () => {
  it("renders the narration as a caption", () => {
    const el = renderScene({
      kind: "result",
      durationInFrames: 60,
      title: "Done",
      text: "Shipped",
      narration: "The feature shipped.",
    });
    expect(el.querySelector('[data-testid="scene-caption"]')?.textContent).toBe("The feature shipped.");
  });

  it("omits the caption when narration is absent", () => {
    const el = renderScene({ kind: "agent", durationInFrames: 60, title: "a", summary: "b" });
    expect(el.querySelector('[data-testid="scene-caption"]')).toBeNull();
  });
});

describe("SceneView: code look", () => {
  const code: Scene = {
    kind: "code",
    durationInFrames: 90,
    path: "src/a.ts",
    language: "typescript",
    before: { code: ["const a = 1;"], startLine: 1 },
    after: { code: ["const a = 2;"], startLine: 1 },
  };

  /** The rounded code card: the parent of the path header. */
  function card(el: HTMLElement): HTMLElement | null {
    return el.querySelector<HTMLElement>('[data-testid="code-path"]')?.parentElement?.parentElement ?? null;
  }

  it("draws no window chrome and the plain border without a look", () => {
    const el = renderScene(code);
    expect(el.querySelector('[data-testid="window-chrome"]')).toBeNull();
    expect(card(el)?.style.border).toBe("2px solid rgb(48, 54, 61)");
    expect(card(el)?.style.boxShadow).not.toContain("80px");
  });

  it("draws window chrome and an accent glow with a look", () => {
    act(() => {
      root.render(
        <SceneView scene={code} frame={0} look={{ accent: "#8cff66", windowChrome: true, glow: true }} />,
      );
    });
    expect(container.querySelectorAll('[data-testid="window-chrome"] span')).toHaveLength(3);
    expect(card(container)?.style.border).toBe("2px solid rgb(140, 255, 102)");
    expect(card(container)?.style.boxShadow).toContain("80px");
  });
});