import { describe, expect, it } from "vitest";
import { createQueue, currentItem, isDone, nextQueue, previousQueue } from "../src/webview/channel/play-queue";
describe("play queue", () => {
  it("plays from the start index to the end, then is done", () => {
    let queue = createQueue(["a", "b", "c"], 1);
    expect(currentItem(queue)).toBe("b");
    queue = nextQueue(queue);
    expect([currentItem(queue), isDone(queue)]).toEqual(["c", false]);
    queue = nextQueue(queue);
    expect([currentItem(queue), isDone(queue)]).toEqual([undefined, true]);
    expect(isDone(nextQueue(queue))).toBe(true);
  });
  it("stays on the first item when going back, and clamps the start", () => {
    const queue = createQueue(["a", "b"], 0);
    expect(currentItem(previousQueue(queue))).toBe("a");
    expect(currentItem(previousQueue(nextQueue(queue)))).toBe("a");
    expect(currentItem(createQueue(["a", "b"], 9))).toBe("b");
    expect(currentItem(createQueue(["a", "b"], -3))).toBe("a");
    expect(isDone(createQueue([], 0))).toBe(true);
  });
  it("copies the list, so later changes do not move the queue", () => {
    const items = ["a", "b"];
    const queue = createQueue(items, 0);
    items.unshift("z");
    expect(currentItem(queue)).toBe("a");
  });
});
