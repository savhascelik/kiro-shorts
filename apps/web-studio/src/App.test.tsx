// apps/web-studio/src/App.test.tsx
// Studio_Shell smoke test (Requirements 2.1, 2.6, 3.1, 9.6, 10.10, 11.2, 12.2,
// 12.5, 13.5). Mounts <App /> into a #root element with createRoot inside
// React's act(). ReelPlayer and useHighlighter are mocked, so no reel
// Player mounts and no Shiki highlighter is created. Uses only react,
// react-dom/client, and vitest (no Testing Library).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { serializeReelFeed } from "@kiro-shorts/core-parser";
import { App } from "./App";
import { buildDemoFeed } from "./feed/load-demo";
import type { ReelPlayerProps } from "./ui/ReelPlayer";

vi.mock("./ui/ReelPlayer", async () => {
  const React = await import("react");
  function ReelPlayer({ reel, ref }: ReelPlayerProps) {
    React.useImperativeHandle(ref, () => ({ toggle: () => undefined }), []);
    return React.createElement("div", { "data-testid": "mock-player", "data-reel-id": reel.id });
  }
  return { ReelPlayer };
});

// A failed highlighter gives plain code, so no Shiki instance is ever created.
vi.mock("@kiro-shorts/reel-player", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@kiro-shorts/reel-player")>()),
  useHighlighter: () => ({ status: "failed" }),
}));

declare global {
  // Tells React 19 this environment supports act(), silencing act warnings.
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Fixture PEM markers are assembled at runtime so no literal secret shape
// appears in the source.
const PEM_BEGIN = `-----BEGIN RSA ${"PRIVATE"} KEY-----`;

/** A `git log -p` commit: one clean file and one with an unterminated PEM block. */
const GIT_LOG_WITH_EXCLUSION = [
  `commit ${"c".repeat(40)}`,
  "Author: Dev Example <dev@example.com>",
  "Date:   Mon Jan 5 10:00:00 2026 +0000",
  "",
  "    Add greeting and key",
  "",
  "diff --git a/src/greet.ts b/src/greet.ts",
  "new file mode 100644",
  "index 0000000..1111111",
  "--- /dev/null",
  "+++ b/src/greet.ts",
  "@@ -0,0 +1,1 @@",
  "+export const greet = (name: string) => `Hello, ${name}`;",
  "diff --git a/keys/id.txt b/keys/id.txt",
  "new file mode 100644",
  "index 0000000..2222222",
  "--- /dev/null",
  "+++ b/keys/id.txt",
  "@@ -0,0 +1,2 @@",
  `+${PEM_BEGIN}`,
  "+fictional-key-body",
  "",
].join("\n");

/** The Demo_Feed manifest as narrated Storyboard_JSON text. */
function narratedStoryboardText(): string {
  const manifest = JSON.parse(serializeReelFeed(buildDemoFeed().manifest)) as Record<
    string,
    unknown
  >;
  manifest.mode = "narrated";
  return JSON.stringify(manifest);
}

describe("App (Studio_Shell)", () => {
  let container: HTMLDivElement;
  let root: Root;
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, "fetch");
    container = document.createElement("div");
    container.id = "root";
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root.render(<App />);
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    fetchSpy.mockRestore();
  });

  function query<T extends Element>(selector: string): T {
    const element = container.querySelector<T>(selector);
    if (element === null) throw new Error(`missing ${selector}`);
    return element;
  }

  /**
   * Selects a file in the Input_Bar file picker, then flushes tasks until the
   * header shows `sourceLabel` (File.text() resolves asynchronously).
   */
  async function selectFile(name: string, text: string, sourceLabel: string): Promise<void> {
    const input = query<HTMLInputElement>('input[type="file"]');
    const file = new File([text], name, { type: "text/plain" });
    Object.defineProperty(input, "files", { configurable: true, value: [file] });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const loaded = () => query(".studio-meta").textContent?.includes(sourceLabel) === true;
    for (let i = 0; i < 20 && !loaded(); i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
    expect(loaded()).toBe(true);
  }

  it("renders the header with the Demo label and reel count, with zero fetch calls", () => {
    expect(document.getElementById("root")).toBe(container);
    expect(query("h1").textContent).toBe("kiro-shorts studio");
    const demo = buildDemoFeed();
    const meta = query(".studio-meta").textContent ?? "";
    expect(meta).toContain("Demo");
    expect(meta).toContain(`${demo.manifest.reels.length} reels`);
    expect(container.querySelector(".badge")).toBeNull();
    expect(container.querySelector(".exclusions")).toBeNull();
    expect(container.querySelectorAll("article.reel-card")).toHaveLength(
      demo.manifest.reels.length,
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("orders the landmark controls Input_Bar, Filter_Tabs, Feed_View", () => {
    const children = Array.from(query("main.studio").children);
    const indexOf = (selector: string) =>
      children.findIndex((element) => element.matches(selector));
    const header = indexOf("header.studio-header");
    const inputBar = indexOf("form.input-bar");
    const tabs = indexOf('[role="tablist"]');
    const feed = indexOf('[role="tabpanel"]');
    const status = indexOf(".status-region");
    expect([header, inputBar, tabs, feed, status].every((i) => i >= 0)).toBe(true);
    expect(header).toBeLessThan(inputBar);
    expect(inputBar).toBeLessThan(tabs);
    expect(tabs).toBeLessThan(feed);
    expect(feed).toBeLessThan(status);
  });

  it("shows the keyboard shortcut hint", () => {
    const hint = query(".shortcut-hint").textContent ?? "";
    for (const key of ["↑/↓", "Space", "←/→"]) {
      expect(hint).toContain(key);
    }
  });

  it("issues zero fetch calls for an invalid URL and shows the inline message", () => {
    const input = query<HTMLInputElement>("#repo-url");
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    act(() => {
      setValue?.call(input, "http://example.com/owner/repo");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => {
      query<HTMLFormElement>("form.input-bar").requestSubmit();
    });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(container.querySelector("#repo-url-error")?.textContent).not.toBe("");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("shows the Narrated badge after loading a narrated storyboard file", async () => {
    await selectFile("story.json", narratedStoryboardText(), "Storyboard file");
    expect(query(".badge").textContent).toBe("Narrated");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("shows a count-only Exclusion_Summary after loading a git log with an excluded file", async () => {
    await selectFile("history.log", GIT_LOG_WITH_EXCLUSION, "git log file");
    expect(query(".exclusions").textContent).toBe(
      "1 segments hidden because they could not be safely redacted",
    );
    expect(container.textContent).not.toContain("keys/id.txt");
    expect(container.textContent).not.toContain("fictional-key-body");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("leaves #root empty after unmount", () => {
    act(() => {
      root.unmount();
    });
    expect(container.childElementCount).toBe(0);
    // Recreate a root so afterEach's unmount has a live root to clean up.
    root = createRoot(container);
  });
});
