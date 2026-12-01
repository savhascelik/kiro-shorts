// The shorts of the story feed. `open` answers with the stored storyboard, a
// template short in automatic mode, or nothing; `make` writes one now (AI per
// the settings); a story that completes after setup is narrated once in the
// background in automatic mode. Cost rules (decision 6): one AI run per story
// completion, stored on disk so it is never paid twice, no automatic retry,
// never in Restricted Mode, and never for members an earlier paid short
// covered (a story that lost its oldest members gets a new id). Every board
// is stored as a v2 record, so the channel of any window can play it; a story
// this window does not know opens from that record. No vscode import.
import type { HostMessage } from "../shared/messages";
import { TEMPLATE_MODEL, type Settings } from "../shared/settings";
import type { StoredFolder, StoredShort } from "../shared/stored-short";
import type { FallbackReason, Storyboard } from "../shared/storyboard";
import type { LiveEntry } from "./channel/channel-entries";
import type { NarrateJob } from "./narrator/narrator-service";
import { buildDigest } from "./narrator/story-digest";
import { templateStoryboard } from "./narrator/template-narrator";
import { narratorJobOf, storedShortOf, toShort, type NarratorJob } from "./short-view";
import { buildStoryCard } from "./story/story-card";
import type { KnownStory, ShortInfo } from "./story/story-engine";
/** One-line notices of a template short that stands in for an AI short. */
export const FALLBACK_NOTICES: Readonly<Record<FallbackReason, string | null>> = Object.freeze({
  "no-ai": null,
  "cli-missing": "Kiro CLI was not found, so the template narrator wrote this short.",
  "signed-out": "Kiro CLI is not signed in, so the template narrator wrote this short.",
  timeout: "The narrator took too long, so the template narrator wrote this short.",
  failed: "The narrator run failed, so the template narrator wrote this short.",
  "invalid-output": "The narrator reply was not usable, so the template narrator wrote this short.",
  restricted: "Restricted Mode: the template narrator wrote this short.",
  "lm-missing": "The IDE language model is not available, so the template narrator wrote this short.",
});
/** Reasons that mean an AI run was attempted (or refused) for these members. */
const ATTEMPTED: readonly FallbackReason[] = ["cli-missing", "signed-out", "timeout", "failed", "invalid-output", "lm-missing"];
export interface ShortsDeps {
  story(id: string): KnownStory | undefined;
  store: {
    get(storyId: string): Storyboard | null;
    snapshot(storyId: string): StoredShort | null;
    put(record: StoredShort): boolean;
    all(): Storyboard[];
  };
  narrator: { narrate(job: NarrateJob): Promise<Storyboard> };
  settings(): Settings;
  setupDone(): boolean;
  /** When setup was first saved (ms), or null. */
  setupDoneAt(): number | null;
  trusted(): boolean;
  /** Key and name of a story's workspace folder. */
  folder(root: string): StoredFolder;
  now(): number;
  post(message: HostMessage): Promise<unknown>;
}
type Listener = (id: string) => void;
/** An AI run was made (or attempted) for the board's members. */
const isPaid = (board: Storyboard): boolean => board.source === "ai" || ATTEMPTED.includes(board.fallbackReason ?? "no-ai");
const sameMembers = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id, i) => id === b[i]);
export class Shorts {
  private readonly boards = new Map<string, Storyboard | null>();
  private readonly writing = new Set<string>();
  /** Member episode ids of every paid board, loaded from the store on first use. */
  private paid: Set<string> | null = null;
  private readonly changeListeners = new Set<Listener>();
  private readonly readyListeners = new Set<Listener>();
  constructor(private readonly deps: ShortsDeps) {}
  /** The short part of a story's card. */
  info(known: KnownStory): ShortInfo {
    const board = this.stored(known);
    const writing = this.writing.has(known.story.id);
    if (!writing && (board === null || this.deps.settings().shorts === "off")) {
      return { short: "none", narrator: null, notice: null };
    }
    return {
      short: writing ? "writing" : "ready",
      narrator: board?.source ?? null,
      notice: board === null || board.fallbackReason === null ? null : FALLBACK_NOTICES[board.fallbackReason],
    };
  }
  /**
   * Posts the short of `id`: stored, else a template in automatic mode, else
   * null. A story this window does not know answers from its stored record.
   */
  async open(id: string): Promise<void> {
    const known = this.deps.story(id);
    if (known !== undefined) {
      await this.postShort(known, this.boardFor(known));
      return;
    }
    const record = this.deps.store.snapshot(id);
    const short = record === null ? null : { storyboard: record.storyboard, scene: record.scene, file: record.file };
    await this.deps.post({ type: "short", storyId: id, short, writing: false });
  }
  /** The worthy stories of `stories` that have a short, made as `open` makes it. */
  liveEntries(stories: readonly KnownStory[]): LiveEntry[] {
    const entries: LiveEntry[] = [];
    for (const known of stories) {
      if (!known.worthy) continue;
      const board = this.boardFor(known);
      if (board === null) continue;
      const { stats, changes, complete } = known;
      const card = buildStoryCard(known.story, { stats, files: changes.files, complete, ...this.info(known) });
      const hasScene = toShort(known, board).scene !== null;
      entries.push({ card, storyboard: board, hasScene, folder: this.deps.folder(known.story.root) });
    }
    return entries;
  }
  /** Writes a short of `id` now; the feed plays the current or a template short meanwhile. */
  async make(id: string): Promise<void> {
    const known = this.deps.story(id);
    if (known === undefined) return;
    await this.write(known);
  }
  /** Folder, title, digest and reply context of a story this window knows, for a Kiro chat request. */
  chatJob(id: string): NarratorJob | undefined {
    const known = this.deps.story(id);
    return known === undefined ? undefined : narratorJobOf(known);
  }
  /**
   * Stores and posts an AI `board` that arrived outside a narrator run (Kiro
   * chat). False, changing nothing, when the story is unknown or its members changed.
   */
  async adopt(storyId: string, memberIds: readonly string[], board: Storyboard): Promise<boolean> {
    const known = this.deps.story(storyId);
    if (known === undefined || !sameMembers(known.memberIds, memberIds)) return false;
    this.persist(known, board);
    await this.postShort(known, board);
    this.emit(this.changeListeners, storyId);
    this.emit(this.readyListeners, storyId);
    return true;
  }
  /** Narrates a story that just completed, when automatic mode allows it. */
  async storyCompleted(known: KnownStory): Promise<void> {
    const settings = this.deps.settings();
    if (!this.deps.setupDone() || settings.shorts !== "auto" || !known.worthy || !this.deps.trusted()) return;
    const doneAt = this.deps.setupDoneAt();
    if (doneAt === null || known.story.endedAt <= doneAt) return;
    const board = this.stored(known);
    if ((board !== null && (isPaid(board) || settings.model === TEMPLATE_MODEL)) || this.coveredByPaid(known)) return;
    await this.write(known);
  }
  /** Calls `listener` with a story id whose card changed (writing started or ended). */
  onChange(listener: Listener): { dispose(): void } {
    this.changeListeners.add(listener);
    return { dispose: () => this.changeListeners.delete(listener) };
  }
  /** Calls `listener` with a story id whose new short is ready. */
  onReady(listener: Listener): { dispose(): void } {
    this.readyListeners.add(listener);
    return { dispose: () => this.readyListeners.delete(listener) };
  }
  private async write(known: KnownStory): Promise<void> {
    const id = known.story.id;
    if (this.writing.has(id)) return;
    this.writing.add(id);
    this.emit(this.changeListeners, id);
    let ready = false;
    try {
      const trusted = this.deps.trusted();
      await this.postShort(known, this.stored(known) ?? this.template(known, trusted ? "no-ai" : "restricted"));
      const board = trusted ? await this.narrate(known) : this.template(known, "restricted");
      this.persist(known, board);
      this.writing.delete(id);
      ready = true;
      await this.postShort(known, board);
    } finally {
      this.writing.delete(id);
      this.emit(this.changeListeners, id);
      if (ready) this.emit(this.readyListeners, id);
    }
  }
  private narrate(known: KnownStory): Promise<Storyboard> {
    const { digest, ctx } = narratorJobOf(known);
    return this.deps.narrator.narrate({ story: known.story, digest, settings: this.deps.settings(), ctx });
  }
  private template(known: KnownStory, reason: FallbackReason): Storyboard {
    const digest = buildDigest(known.story, known.changes, known.stats);
    const ctx = { storyId: known.story.id, memberIds: known.memberIds, language: this.deps.settings().language };
    return templateStoryboard(known.story, digest, ctx, reason);
  }
  /** The stored board, else a stored template in automatic mode; old templates are rebuilt. */
  private boardFor(known: KnownStory): Storyboard | null {
    const board = this.stored(known);
    if (board === null) {
      if (this.deps.settings().shorts !== "auto") return null;
      const made = this.template(known, this.deps.trusted() ? "no-ai" : "restricted");
      this.persist(known, made);
      return made;
    }
    if (board.source !== "template") return board;
    // Free and deterministic: old template shorts get the current title and lines.
    const fresh = this.template(known, board.fallbackReason ?? "no-ai");
    if (JSON.stringify(fresh) !== JSON.stringify(board)) this.persist(known, fresh);
    return fresh;
  }
  /** The stored storyboard of `known` when it was made for the same members. */
  private stored(known: KnownStory): Storyboard | null {
    const id = known.story.id;
    if (!this.boards.has(id)) this.boards.set(id, this.deps.store.get(id));
    const board = this.boards.get(id) ?? null;
    return board !== null && sameMembers(board.memberIds, known.memberIds) ? board : null;
  }
  private paidIds(): Set<string> {
    if (this.paid === null) {
      this.paid = new Set();
      for (const board of this.deps.store.all()) this.markPaid(board);
    }
    return this.paid;
  }
  private markPaid(board: Storyboard): void {
    if (!isPaid(board)) return;
    const paid = this.paidIds();
    for (const id of board.memberIds) paid.add(id);
  }
  /** Every member of `known` was in a story whose short was already paid for. */
  private coveredByPaid(known: KnownStory): boolean {
    const paid = this.paidIds();
    return known.memberIds.length > 0 && known.memberIds.every((id) => paid.has(id));
  }
  private persist(known: KnownStory, board: Storyboard): void {
    this.boards.set(board.storyId, board);
    this.deps.store.put(storedShortOf(known, board, this.deps.folder(known.story.root), this.deps.now()));
    this.markPaid(board);
  }
  private postShort(known: KnownStory, board: Storyboard | null): Promise<unknown> {
    const id = known.story.id;
    const short = board === null ? null : toShort(known, board);
    return this.deps.post({ type: "short", storyId: id, short, writing: this.writing.has(id) });
  }
  private emit(listeners: Set<Listener>, id: string): void {
    for (const listener of [...listeners]) listener(id);
  }
}
