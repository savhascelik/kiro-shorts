// Header, Status_Region, and reduced-motion hook checks
// (Requirements 2.1, 2.6, 6.5, 10.10, 11.2, 11.3, 12.4, 12.5).
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ExclusionRecord } from "@kiro-shorts/core-parser";
import { buildDemoFeed } from "../feed/load-demo";
import type { CurrentFeed } from "../feed/types";
import { ShortcutHint } from "./ShortcutHint";
import { StatusRegion } from "./StatusRegion";
import { StudioHeader } from "./StudioHeader";
import { useReducedMotion } from "./use-reduced-motion";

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

function render(node: ReactNode): void {
  act(() => root.render(node));
}

describe("StudioHeader", () => {
  it("shows the title, Demo label, manifest source, and reel count", () => {
    const feed = buildDemoFeed();
    render(<StudioHeader feed={feed} />);
    expect(container.querySelector("h1")?.textContent).toBe("kiro-shorts studio");
    const meta = container.querySelector(".studio-meta")?.textContent ?? "";
    expect(meta).toContain("Demo");
    expect(meta).toContain(feed.manifest.source);
    expect(meta).toContain(`${feed.manifest.reels.length} reels`);
    expect(container.querySelector(".badge")).toBeNull();
  });

  it("shows the Narrated badge and a count-only Exclusion_Summary", () => {
    const demo = buildDemoFeed();
    const exclusion: ExclusionRecord = {
      segmentKind: "file-diff",
      path: "secret-path.env",
      reason: "secret-reason",
    };
    const feed: CurrentFeed = {
      ...demo,
      source: "storyboard-file",
      manifest: { ...demo.manifest, mode: "narrated" },
      exclusions: [exclusion, exclusion],
    };
    render(<StudioHeader feed={feed} />);
    expect(container.querySelector(".badge")?.textContent).toBe("Narrated");
    expect(container.textContent).toContain("Storyboard file");
    const summary = container.querySelector(".exclusions")?.textContent;
    expect(summary).toBe("2 segments hidden because they could not be safely redacted");
    expect(container.textContent).not.toContain("secret-path");
    expect(container.textContent).not.toContain("secret-reason");
  });
});

describe("StatusRegion", () => {
  it("renders a polite status and no alert when there are no lines", () => {
    render(<StatusRegion statusText="Reel 1 of 3: Intro" alertLines={[]} />);
    const status = container.querySelector('[role="status"]');
    expect(status?.getAttribute("aria-live")).toBe("polite");
    expect(status?.textContent).toBe("Reel 1 of 3: Intro");
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("renders one alert line per entry", () => {
    render(<StatusRegion statusText="" alertLines={["a at /x", "b at /y"]} />);
    const alert = container.querySelector('[role="alert"]');
    expect(alert?.children).toHaveLength(2);
    expect(alert?.children[1]?.textContent).toBe("b at /y");
  });
});

describe("ShortcutHint and useReducedMotion", () => {
  it("lists the navigation, playback, and tab keys", () => {
    render(<ShortcutHint />);
    const text = container.textContent ?? "";
    for (const key of ["↑/↓", "Space", "←/→", "Home/End"]) {
      expect(text).toContain(key);
    }
  });

  it("reports false when matchMedia does not match", () => {
    function Probe() {
      return <span>{String(useReducedMotion())}</span>;
    }
    render(<Probe />);
    expect(container.textContent).toBe("false");
  });
});
