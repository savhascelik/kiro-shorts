// The channel's play queue: a fixed list taken from the filtered grid and the
// position in it. Pure; moving past the last item makes the queue done.
export interface PlayQueue<T> {
  readonly items: readonly T[];
  readonly index: number;
}
/** A queue over a copy of `items`, starting at `start` (clamped into the list). */
export function createQueue<T>(items: readonly T[], start: number): PlayQueue<T> {
  const last = Math.max(0, items.length - 1);
  const index = Number.isInteger(start) ? Math.min(Math.max(start, 0), last) : 0;
  return { items: [...items], index };
}
/** The item now playing, or undefined when the queue is done or empty. */
export function currentItem<T>(queue: PlayQueue<T>): T | undefined {
  return queue.items[queue.index];
}
/** The queue moved to the next item; past the last item it is done. */
export function nextQueue<T>(queue: PlayQueue<T>): PlayQueue<T> {
  return { items: queue.items, index: Math.min(queue.index + 1, queue.items.length) };
}
/** The queue moved to the previous item; the first item stays first. */
export function previousQueue<T>(queue: PlayQueue<T>): PlayQueue<T> {
  return { items: queue.items, index: Math.max(queue.index - 1, 0) };
}
/** The queue without the current item, now at the item after it; done when that was the last. */
export function dropCurrent<T>(queue: PlayQueue<T>): PlayQueue<T> {
  const items = queue.items.filter((_, index) => index !== queue.index);
  return { items, index: Math.min(queue.index, items.length) };
}
/** True when nothing is left to play. */
export function isDone<T>(queue: PlayQueue<T>): boolean {
  return queue.index >= queue.items.length;
}
