// Sanity tests for useFeedLoader: nothing is dispatched on mount, Load Demo
// dispatches a feed, `.JSON` files go to the storyboard loader, and a
// superseded file read is discarded.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { StudioAction } from "../ui/studio-reducer";
import { useFeedLoader, type FeedLoader } from "./use-feed-loader";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("useFeedLoader", () => {
  let container: HTMLDivElement;
  let root: Root;
  let loader: FeedLoader;
  let actions: StudioAction[];

  function Harness(): null {
    loader = useFeedLoader((action) => actions.push(action));
    return null;
  }

  beforeEach(() => {
    actions = [];
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root.render(<Harness />));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("dispatches nothing on mount", () => {
    expect(actions).toEqual([]);
  });

  it("loadDemo dispatches load-started then feed-loaded with the demo feed", () => {
    loader.loadDemo();
    expect(actions.map((a) => a.type)).toEqual(["load-started", "feed-loaded"]);
    const loaded = actions[1];
    expect(loaded?.type === "feed-loaded" && loaded.feed.source).toBe("demo");
  });

  it("a newer loadDemo discards an older file read", async () => {
    let finishRead: (text: string) => void = () => undefined;
    const pending = new Promise<string>((resolve) => {
      finishRead = resolve;
    });
    loader.loadFile({ name: "story.json", size: 2, text: () => pending });
    loader.loadDemo();
    await act(async () => {
      finishRead("{}");
      await pending;
      await Promise.resolve();
    });
    expect(actions.map((a) => a.type)).toEqual(["load-started", "load-started", "feed-loaded"]);
    const loaded = actions[2];
    expect(loaded?.type === "feed-loaded" && loaded.feed.source).toBe("demo");
  });

  it("routes a .JSON file to the storyboard loader", async () => {
    const file = { name: "story.JSON", size: 2, text: () => Promise.resolve("{}") };
    await act(async () => {
      loader.loadFile(file);
    });
    const last = actions.at(-1);
    expect(last?.type).toBe("load-failed");
    expect(last?.type === "load-failed" && last.error.kind).toBe("invalid-storyboard");
  });
});
