// Turns the watched episodes into stories and story cards. Regroups on every
// refresh (a new episode, or the 60 s tick that notices idle completion),
// caches diff stats per tree pair and the changes per story (dropping pairs
// no current story uses), reads full diffs only for stories that can be
// posted, and reports each story once per member count when it turns
// complete. In Restricted Mode it runs no git: a clone can ship episode
// files, a git.exe or diff drivers.
// No vscode import; every side effect is injected.
import { MAX_POSTED_STORIES } from "../../shared/messages";
import type { DiffStats, NarratorSource, ShortState, StoryCard, StoryFile, StoryFileStatus } from "../../shared/story";
import { groupStories, type Story, type StoryEntry } from "./group-stories";
import { buildStoryCard, titleOf } from "./story-card";
import { buildStoryChanges, type StoryChanges } from "./story-changes";
import { isComplete, isWorthy, storyTrees } from "./story-status";
import { displayPath } from "./story-text";
/** How often completion is re-checked without new episodes. */
export const STORY_TICK_MS = 60000;
export interface EngineDisposable {
  dispose(): void;
}
export interface StoryEngineDeps {
  episodes(): readonly StoryEntry[];
  numstat(root: string, from: string, to: string): Promise<DiffStats | null>;
  diff(root: string, from: string, to: string): Promise<string | null>;
  now(): number;
  /** Newest open-episode activity of a folder (`folderActiveAt`). */
  activeAt(root: string): number | null;
  trusted(): boolean;
  /** Calls `callback` every `ms` until disposed. */
  timer(callback: () => void, ms: number): EngineDisposable;
}
/** A story with everything the cards and shorts need. */
export interface KnownStory {
  story: Story;
  memberIds: string[];
  stats: DiffStats | null;
  /** From the story diff, or the members' recorded changes without git (no scenes then). */
  changes: StoryChanges;
  worthy: boolean;
  complete: boolean;
}
/** The short part of a card, supplied by the caller of `cards`. */
export interface ShortInfo {
  short: ShortState;
  narrator: NarratorSource | null;
  notice: string | null;
  /** The short's storyboard title; null without a short (the card keeps the prompt title). */
  title: string | null;
}
const ABSOLUTE = /^(?:[A-Za-z]:[\\/]|[\\/])/;
function statusLetter(status: string): StoryFileStatus {
  const letter = status.charAt(0);
  return letter === "A" || letter === "D" || letter === "R" ? letter : "M";
}
/** The union of the members' recorded changes, by path; no counts or lines. */
function recordedFiles(story: Story): StoryFile[] {
  const byPath = new Map<string, StoryFile>();
  for (const { episode } of story.members) {
    for (const change of episode.changes) {
      if (ABSOLUTE.test(change.path)) continue;
      const path = displayPath(change.path);
      if (path !== "") byPath.set(path, { status: statusLetter(change.status), path, line: null, added: 0, removed: 0 });
    }
  }
  return [...byPath.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}
export class StoryEngine {
  private known = new Map<string, KnownStory>();
  /** Story ids, newest end first. */
  private order: string[] = [];
  private readonly statsCache = new Map<string, Promise<DiffStats | null>>();
  private readonly changesCache = new Map<string, Promise<StoryChanges | null>>();
  private readonly fired = new Set<string>();
  private readonly changeListeners = new Set<() => void>();
  private readonly completeListeners = new Set<(known: KnownStory) => void>();
  /** Cache keys used by the current recompute. */
  private used = new Set<string>();
  private firstPassDone = false;
  private signature = "";
  private running: Promise<void> = Promise.resolve();
  private queued: Promise<void> | null = null;
  private ticker: EngineDisposable | null = null;
  constructor(private readonly deps: StoryEngineDeps) {}
  /** Starts the completion tick and the first grouping. */
  start(): Promise<void> {
    this.ticker ??= this.deps.timer(() => void this.refresh(), STORY_TICK_MS);
    return this.refresh();
  }
  /** Regroups the episodes; calls queued while one runs share the next run. */
  refresh(): Promise<void> {
    if (this.queued !== null) return this.queued;
    const run = this.running.then(() => {
      this.queued = null;
      return this.recompute();
    });
    this.queued = run;
    this.running = run.catch(() => undefined);
    return run;
  }
  /** The worthy stories, newest first, at most MAX_POSTED_STORIES (the ones with full diffs). */
  worthy(): KnownStory[] {
    return this.order
      .map((id) => this.known.get(id))
      .filter((known): known is KnownStory => known !== undefined && known.worthy)
      .slice(0, MAX_POSTED_STORIES);
  }
  /** Cards of the worthy stories, newest first, at most MAX_POSTED_STORIES. */
  cards(info: (known: KnownStory) => ShortInfo): StoryCard[] {
    return this.worthy().map((known) =>
      buildStoryCard(known.story, { stats: known.stats, files: known.changes.files, complete: known.complete, ...info(known) }),
    );
  }
  /** True once the first grouping finished; before it `cards()` is not yet meaningful. */
  get loaded(): boolean {
    return this.firstPassDone;
  }
  story(id: string): KnownStory | undefined {
    return this.known.get(id);
  }
  /** Calls `listener` when the stories or their status changed. */
  onChange(listener: () => void): EngineDisposable {
    this.changeListeners.add(listener);
    return { dispose: () => this.changeListeners.delete(listener) };
  }
  /** Calls `listener` once per story id and member count when the story is complete. */
  onComplete(listener: (known: KnownStory) => void): EngineDisposable {
    this.completeListeners.add(listener);
    return { dispose: () => this.completeListeners.delete(listener) };
  }
  dispose(): void {
    this.ticker?.dispose();
    this.ticker = null;
    this.changeListeners.clear();
    this.completeListeners.clear();
  }
  private statsOf(root: string, trees: { from: string; to: string }): Promise<DiffStats | null> {
    const key = `${root}\0${trees.from}\0${trees.to}`;
    this.used.add(key);
    let stats = this.statsCache.get(key);
    if (stats === undefined) {
      stats = this.deps.numstat(root, trees.from, trees.to).catch(() => null);
      this.statsCache.set(key, stats);
    }
    return stats;
  }
  private changesOf(story: Story, trees: { from: string; to: string }): Promise<StoryChanges | null> {
    const title = titleOf(story);
    const key = `${story.root}\0${trees.from}\0${trees.to}\0${title}`;
    this.used.add(key);
    let changes = this.changesCache.get(key);
    if (changes === undefined) {
      changes = this.deps
        .diff(story.root, trees.from, trees.to)
        .then((text) => (text === null ? null : buildStoryChanges(text, title)))
        .catch(() => null);
      this.changesCache.set(key, changes);
    }
    return changes;
  }
  /** `withDiff`: the story can still be posted, so its full diff is worth reading. */
  private async describe(
    story: Story,
    trusted: boolean,
    now: number,
    active: Map<string, number | null>,
    withDiff: boolean,
  ): Promise<KnownStory> {
    const trees = trusted ? storyTrees(story) : null;
    const stats = trees === null ? null : await this.statsOf(story.root, trees);
    const recorded = recordedFiles(story);
    const worthy = isWorthy(stats, recorded.length);
    let changes: StoryChanges = { files: recorded, scenes: [] };
    if (withDiff && worthy && trees !== null && stats !== null) changes = (await this.changesOf(story, trees)) ?? changes;
    if (!active.has(story.root)) active.set(story.root, this.deps.activeAt(story.root));
    const complete = isComplete(story, now, active.get(story.root) ?? null);
    return { story, memberIds: story.members.map(({ episode }) => episode.id), stats, changes, worthy, complete };
  }
  private async recompute(): Promise<void> {
    const trusted = this.deps.trusted();
    const now = this.deps.now();
    const active = new Map<string, number | null>();
    const known = new Map<string, KnownStory>();
    const order: string[] = [];
    let worthyCount = 0;
    this.used = new Set();
    for (const story of groupStories(this.deps.episodes())) {
      const entry = await this.describe(story, trusted, now, active, worthyCount < MAX_POSTED_STORIES);
      if (entry.worthy) worthyCount += 1;
      known.set(story.id, entry);
      order.push(story.id);
    }
    for (const cache of [this.statsCache, this.changesCache]) {
      for (const key of [...cache.keys()]) if (!this.used.has(key)) cache.delete(key);
    }
    this.known = known;
    this.order = order;
    this.firstPassDone = true;
    const signature = JSON.stringify(
      order.map((id) => {
        const entry = known.get(id);
        return [id, entry?.memberIds.length, entry?.complete, entry?.worthy, entry?.stats, entry?.changes.files.length];
      }),
    );
    if (signature !== this.signature) {
      this.signature = signature;
      for (const listener of [...this.changeListeners]) listener();
    }
    for (const id of order) {
      const entry = known.get(id);
      if (entry === undefined || !entry.complete) continue;
      const key = `${id}#${entry.memberIds.length}`;
      if (this.fired.has(key)) continue;
      this.fired.add(key);
      for (const listener of [...this.completeListeners]) listener(entry);
    }
  }
}
