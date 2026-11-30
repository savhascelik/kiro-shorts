// Sanity tests for useFeedLoader: no fetch on mount, invalid URL issues zero
// requests, Load Demo dispatches a feed, and a superseded load is discarded.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StudioAction } from "../ui/studio-reducer";
import { useFeedLoader, type FeedLoader } from "./use-feed-loader";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("useFeedLoader", () => {
  let container: HTMLDivElement;
  let root: Root;
  let loader: FeedLoader;
  let actions: StudioAction[];
  let fetchImpl: ReturnType<typeof vi.fn>;

  function Harness(): null {
    loader = useFeedLoader((action) => actions.push(action), fetchImpl as unknown as typeof fetch);
    return null;
  }

  beforeEach(() => {
    actions = [];
    // Never settles unless aborted, so a load stays in flight.
    fetchImpl = vi.fn(
      (_input: unknown, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root.render(<Harness />));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("issues zero requests on mount", () => {
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(actions).toEqual([]);
  });

  it("dispatches url-invalid and issues zero requests for an invalid URL", () => {
    loader.fetchRepo("http://example.com/owner/repo");
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(actions).toEqual([{ type: "url-invalid", code: "unsupported-scheme" }]);
  });

  it("loadDemo dispatches load-started then feed-loaded with the demo feed", () => {
    loader.loadDemo();
    expect(actions.map((a) => a.type)).toEqual(["load-started", "feed-loaded"]);
    const loaded = actions[1];
    expect(loaded?.type === "feed-loaded" && loaded.feed.source).toBe("demo");
  });

  it("a new load aborts the in-flight fetch and its result is discarded", async () => {
    loader.fetchRepo("https://github.com/owner/repo");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const init = fetchImpl.mock.calls[0]?.[1] as RequestInit | undefined;
    loader.loadDemo();
    expect(init?.signal?.aborted).toBe(true);
    await act(async () => {
      await Promise.resolve();
    });
    expect(actions.map((a) => a.type)).toEqual(["load-started", "load-started", "feed-loaded"]);
  });

  it("cancel aborts the fetch and dispatches load-cancelled only", async () => {
    loader.fetchRepo("https://github.com/owner/repo");
    const init = fetchImpl.mock.calls[0]?.[1] as RequestInit | undefined;
    loader.cancel();
    expect(init?.signal?.aborted).toBe(true);
    await act(async () => {
      await Promise.resolve();
    });
    expect(actions.map((a) => a.type)).toEqual(["load-started", "load-cancelled"]);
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
