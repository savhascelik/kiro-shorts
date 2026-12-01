// Delete and Undo of a short from the channel or the Reels view. Delete
// removes only the story's file in the short cache (`ShortStore.take`) and
// marks the story hidden, so automatic mode never narrates it again and the
// feed and the channel leave it out. It never touches the workspace, its
// code or its episodes. The removed text stays in memory for UNDO_KEEP_MS so
// Undo can write it back. No vscode import.
/** How long a deleted short can be restored. */
export const UNDO_KEEP_MS = 60_000;
export interface ShortDeletionDeps {
  store: { take(id: string): string | null; restore(id: string, text: string): boolean };
  hidden: { mark(id: string, at: number): boolean; unmark(id: string): boolean };
  /** Drops what the shorts cached of story `id` and reposts the cards and entries. */
  forget(id: string): void;
  now(): number;
}
interface Taken {
  /** The removed file text; null when the story had no cached file. */
  text: string | null;
  at: number;
}
export class ShortDeletion {
  private readonly taken = new Map<string, Taken>();
  constructor(private readonly deps: ShortDeletionDeps) {}
  /** Deletes the cached short of `id` and hides the story; false (changing nothing) when hiding failed. */
  delete(id: string): boolean {
    const { store, hidden, now } = this.deps;
    this.expire();
    const at = now();
    const text = store.take(id);
    if (!hidden.mark(id, at)) {
      if (text !== null) store.restore(id, text);
      return false;
    }
    this.taken.set(id, { text, at });
    this.deps.forget(id);
    return true;
  }
  /** Restores a short deleted less than UNDO_KEEP_MS ago; false when there is nothing to restore. */
  undo(id: string): boolean {
    this.expire();
    const taken = this.taken.get(id);
    if (taken === undefined) return false;
    if (taken.text !== null && !this.deps.store.restore(id, taken.text)) return false;
    this.taken.delete(id);
    this.deps.hidden.unmark(id);
    this.deps.forget(id);
    return true;
  }
  private expire(): void {
    const now = this.deps.now();
    for (const [id, { at }] of [...this.taken]) if (now - at >= UNDO_KEEP_MS) this.taken.delete(id);
  }
}
