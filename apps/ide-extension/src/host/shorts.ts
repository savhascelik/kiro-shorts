// The shorts of the story feed. `open` answers with the stored storyboard, a
// template short in automatic mode, or nothing; `make` writes one now (AI per
// the settings); a story that completes after setup is narrated once in the
// background in automatic mode. Cost rules (decision 6): one AI run per story
// completion, stored on disk so it is never paid twice, no automatic retry,
// never in Restricted Mode, and never for members an earlier paid short
// covered (a story that lost its oldest members gets a new id). Every board
// is stored as a v2 record with the narrator's scene script (animated AI
// shorts) or none, so the channel of any window can play it; a story this
// window does not know opens from that record. A hidden (deleted) story has
// no short: it is never narrated, listed or opened, and a short that was being written
// when its story was deleted is dropped. No vscode import.
import type { HostMessage } from "../shared/messages";
import { TEMPLATE_MODEL, type Settings } from "../shared/settings";
import type { StoredFolder, StoredShort } from "../shared/stored-short";
import type { FallbackReason, Short, Storyboard } from "../shared/storyboard";
import type { LiveEntry } from "./channel/channel-entries";
import { FALLBACK_NOTICES } from "./fallback-notices";
import type { NarrateJob } from "./narrator/narrator-service";
import { cardScriptFacts, postedScript, type NarrationResult } from "./narrator/scene-scripts";
import { buildDigest } from "./narrator/story-digest";
import { templateStoryboard } from "./narrator/template-narrator";
import { isPaid, PaidMembers } from "./paid-members";
import { narratorJobOf, storedShortOf, toShort, type NarratorJob } from "./short-view";
import { buildStoryCard } from "./story/story-card";
import type { KnownStory, ShortInfo } from "./story/story-engine";
export { FALLBACK_NOTICES };
export interface ShortsDeps {
  story(id: string): KnownStory | undefined;
  store: {
    get(storyId: string): Storyboard | null;
    snapshot(storyId: string): StoredShort | null;
    put(record: StoredShort): boolean;
    all(): Storyboard[];
  };
  narrator: { narrate(job: NarrateJob): Promise<NarrationResult> };
  settings(): Settings;
  setupDone(): boolean;
  /** When setup was first saved (ms), or null. */
  setupDoneAt(): number | null;
  trusted(): boolean;
  /** Key and name of a story's workspace folder. */
  folder(root: string): StoredFolder;
  now(): number;
  post(message: HostMessage): Promise<unknown>;
  /** Ids of the hidden (deleted) stories, read again on every call. */
  hidden(): ReadonlySet<string>;
  /** Called with every board after it was stored (the neural voice queues its audio). */
  stored?(board: Storyboard): void;
}
type Listener = (id: string) => void;
const sameMembers = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id, i) => id === b[i]);
/** A board without a narrator script (template and v0.2 shorts): the deterministic script is posted. */
const withoutScript = (storyboard: Storyboard): NarrationResult => ({ storyboard, script: null });
export class Shorts {
  /** The stored board and narrator script of each story read so far. */
  private readonly results = new Map<string, NarrationResult | null>();
  private readonly writing = new Set<string>();
  private readonly paid: PaidMembers;
  private readonly changeListeners = new Set<Listener>();
  private readonly readyListeners = new Set<Listener>();
  constructor(private readonly deps: ShortsDeps) {
    this.paid = new PaidMembers(() => deps.store.all());
  }
  /** The short part of a story's card. */
  info(known: KnownStory): ShortInfo {
    const board = this.stored(known)?.storyboard ?? null;
    const writing = this.writing.has(known.story.id);
    const off = this.deps.settings().shorts === "off";
    if (!writing && (board === null || off)) {
      return { short: "none", narrator: null, notice: null, title: null };
    }
    return {
      short: writing ? "writing" : "ready",
      narrator: board?.source ?? null,
      notice: board === null || board.fallbackReason === null ? null : FALLBACK_NOTICES[board.fallbackReason],
      title: board === null || off ? null : board.title,
    };
  }
  /**
   * Posts the short of `id`: stored, else a template in automatic mode, else
   * null. A story this window does not know answers from its stored record.
   */
  async open(id: string): Promise<void> {
    const known = this.deps.story(id);
    if (known !== undefined) {
      await this.postShort(known, this.resultFor(known, this.deps.hidden()));
      return;
    }
    const record = this.deps.hidden().has(id) ? null : this.deps.store.snapshot(id);
    await this.deps.post({ type: "short", storyId: id, short: record === null ? null : this.recordShort(record), writing: false });
  }
  /** The worthy stories of `stories` that have a short, made as `open` makes it. */
  liveEntries(stories: readonly KnownStory[]): LiveEntry[] {
    const entries: LiveEntry[] = [];
    const hidden = this.deps.hidden();
    for (const known of stories) {
      if (!known.worthy) continue;
      const result = this.resultFor(known, hidden);
      if (result === null) continue;
      const { stats, changes, complete } = known;
      const card = buildStoryCard(known.story, { stats, files: changes.files, complete, ...this.info(known) });
      const short = toShort(known, result.storyboard, result.script, this.deps.settings());
      entries.push({ card, storyboard: short.storyboard, script: short.script, hasScene: short.scene !== null, folder: this.deps.folder(known.story.root) });
    }
    return entries;
  }
  /** Writes a short of `id` now; the feed plays the current or a template short meanwhile. */
  async make(id: string): Promise<void> {
    const known = this.deps.story(id);
    if (known === undefined || this.deps.hidden().has(id)) return;
    await this.write(known);
  }
  /** The ids of the hidden (deleted) stories. */
  hiddenIds(): ReadonlySet<string> {
    return this.deps.hidden();
  }
  /** Drops the cached short of `id` (after a delete or an undo) and reports its card changed. */
  forget(id: string): void {
    this.results.delete(id);
    this.emit(this.changeListeners, id);
  }
  /** Folder, title, digest and reply context of a story this window knows, for a Kiro chat request. */
  chatJob(id: string): NarratorJob | undefined {
    const known = this.deps.story(id);
    return known === undefined ? undefined : narratorJobOf(known);
  }
  /**
   * Stores and posts an AI `result` that arrived outside a narrator run (Kiro
   * chat). False, changing nothing, when the story is unknown, hidden or its members changed.
   */
  async adopt(storyId: string, memberIds: readonly string[], result: NarrationResult): Promise<boolean> {
    const known = this.deps.story(storyId);
    if (known === undefined || this.deps.hidden().has(storyId) || !sameMembers(known.memberIds, memberIds)) return false;
    this.persist(known, result);
    await this.postShort(known, result);
    this.emit(this.changeListeners, storyId);
    this.emit(this.readyListeners, storyId);
    return true;
  }
  /** Narrates a story that just completed, when automatic mode allows it. */
  async storyCompleted(known: KnownStory): Promise<void> {
    const settings = this.deps.settings();
    if (!this.deps.setupDone() || settings.shorts !== "auto" || !known.worthy || !this.deps.trusted()) return;
    if (this.deps.hidden().has(known.story.id)) return;
    const doneAt = this.deps.setupDoneAt();
    if (doneAt === null || known.story.endedAt <= doneAt) return;
    const board = this.stored(known)?.storyboard ?? null;
    if ((board !== null && (isPaid(board) || settings.model === TEMPLATE_MODEL)) || this.paid.covers(known.memberIds)) return;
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
      const result = trusted ? await this.narrate(known) : this.template(known, "restricted");
      // Deleted while the narrator wrote: keep the cache empty and raise no new-short sign.
      if (this.deps.hidden().has(id)) return;
      this.persist(known, result);
      this.writing.delete(id);
      ready = true;
      await this.postShort(known, result);
    } finally {
      this.writing.delete(id);
      this.emit(this.changeListeners, id);
      if (ready) this.emit(this.readyListeners, id);
    }
  }
  private narrate(known: KnownStory): Promise<NarrationResult> {
    const { digest, ctx } = narratorJobOf(known);
    return this.deps.narrator.narrate({ story: known.story, digest, settings: this.deps.settings(), ctx });
  }
  private template(known: KnownStory, reason: FallbackReason): NarrationResult {
    const digest = buildDigest(known.story, known.changes, known.stats);
    const ctx = { storyId: known.story.id, memberIds: known.memberIds, language: this.deps.settings().language };
    return withoutScript(templateStoryboard(known.story, digest, ctx, reason));
  }
  /** The stored result, else a stored template in automatic mode; old templates are rebuilt; null when hidden. */
  private resultFor(known: KnownStory, hidden: ReadonlySet<string>): NarrationResult | null {
    if (hidden.has(known.story.id)) return null;
    const result = this.stored(known);
    if (result === null) {
      if (this.deps.settings().shorts !== "auto") return null;
      const made = this.template(known, this.deps.trusted() ? "no-ai" : "restricted");
      this.persist(known, made);
      return made;
    }
    const board = result.storyboard;
    if (board.source !== "template") return result;
    // Free and deterministic: old template shorts get the current title and lines.
    const fresh = this.template(known, board.fallbackReason ?? "no-ai");
    if (JSON.stringify(fresh) !== JSON.stringify(result)) this.persist(known, fresh);
    return fresh;
  }
  /** The stored board and script of `known` when they were made for the same members. */
  private stored(known: KnownStory): NarrationResult | null {
    const id = known.story.id;
    if (!this.results.has(id)) this.results.set(id, this.load(id));
    const result = this.results.get(id) ?? null;
    return result !== null && sameMembers(result.storyboard.memberIds, known.memberIds) ? result : null;
  }
  /** The v2 record of `id`, else a v0.2 storyboard without a script. */
  private load(id: string): NarrationResult | null {
    const record = this.deps.store.snapshot(id);
    if (record !== null) return { storyboard: record.storyboard, script: record.script };
    const board = this.deps.store.get(id);
    return board === null ? null : withoutScript(board);
  }
  private persist(known: KnownStory, result: NarrationResult): void {
    this.results.set(result.storyboard.storyId, result);
    this.deps.store.put(storedShortOf(known, result, this.deps.folder(known.story.root), this.deps.now()));
    this.paid.mark(result.storyboard);
    this.deps.stored?.(result.storyboard);
  }
  /** The short of a record of a story this window does not know. */
  private recordShort(record: StoredShort): Short {
    const script = postedScript(record.storyboard, record.script, cardScriptFacts(record.card), this.deps.settings().animated);
    return { storyboard: record.storyboard, scene: record.scene, file: record.file, script };
  }
  private postShort(known: KnownStory, result: NarrationResult | null): Promise<unknown> {
    const id = known.story.id;
    const short = result === null ? null : toShort(known, result.storyboard, result.script, this.deps.settings());
    return this.deps.post({ type: "short", storyId: id, short, writing: this.writing.has(id) });
  }
  private emit(listeners: Set<Listener>, id: string): void {
    for (const listener of [...listeners]) listener(id);
  }
}
