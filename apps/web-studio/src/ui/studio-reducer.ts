/**
 * Studio state and its pure reducer (design: Studio state).
 *
 * The reducer has no side effects. Every status and alert string comes from
 * `feed/messages.ts`, so only counts, error codes, Kind_Labels, and reel
 * titles from a validated manifest reach the Status_Region (Requirement 11.3).
 */
import type { Reel, ReelKind, RepoUrlErrorCode } from "@kiro-shorts/core-parser";
import { KIND_LABELS } from "../feed/kind-labels";
import {
  EMPTY_GITHUB_FEED_MESSAGE,
  LOAD_CANCELLED_MESSAGE,
  emptyFilterMessage,
  fetchProgressMessage,
  formatLoadError,
  parseIssueCountMessage,
  skippedCountMessage,
} from "../feed/messages";
import type { FetchProgress } from "../feed/repo-fetcher";
import type { CurrentFeed, LoadError } from "../feed/types";

export type KindFilter = "all" | ReelKind;
export type LoadStatus = "idle" | "loading";

export interface StudioState {
  feed: CurrentFeed;
  kindFilter: KindFilter;
  /** Index into `visibleReels(feed, kindFilter)`. */
  activeIndex: number;
  loadStatus: LoadStatus;
  /** Polite live text: progress, Active_Reel announcement, notices. */
  statusMessage: string;
  /** `role="alert"` lines; `[]` when none. */
  alertLines: string[];
  /** Shown next to the URL field. */
  urlError?: RepoUrlErrorCode;
}

export type StudioAction =
  | { type: "load-started" }
  | { type: "load-progress"; progress: FetchProgress }
  | { type: "feed-loaded"; feed: CurrentFeed; notice?: string }
  | { type: "load-failed"; error: LoadError }
  | { type: "load-cancelled" }
  | { type: "url-invalid"; code: RepoUrlErrorCode }
  | { type: "filter-changed"; filter: KindFilter }
  | { type: "active-changed"; index: number };

/** Separator between the parts of a combined status message. */
const STATUS_SEPARATOR = ". ";

/** The Reels the Kind_Filter selects, in feed order (Requirement 5.3). */
export function visibleReels(feed: CurrentFeed, filter: KindFilter): Reel[] {
  const reels = feed.manifest.reels;
  return filter === "all" ? reels : reels.filter((reel) => reel.kind === filter);
}

/** Clamps `index` into `[0, count - 1]`; `0` when `count` is below 1. */
function clampIndex(index: number, count: number): number {
  if (count < 1 || !Number.isFinite(index)) {
    return 0;
  }
  return Math.min(Math.max(Math.trunc(index), 0), count - 1);
}

/**
 * The next or previous index, clamped with no wrap (D5, Requirements 4.6,
 * 4.7): previous at the first index and next at the last are identities.
 */
export function stepIndex(index: number, count: number, delta: -1 | 1): number {
  return clampIndex(index + delta, count);
}

/** `Reel <position> of <count>: <title>` (Requirement 4.9). */
export function activeAnnouncement(position: number, count: number, title: string): string {
  return `Reel ${position} of ${count}: ${title}`;
}

/** Announcement for the reel at `index` of `reels`, or `undefined` when empty. */
function announceAt(reels: readonly Reel[], index: number): string | undefined {
  const reel = reels[index];
  return reel === undefined ? undefined : activeAnnouncement(index + 1, reels.length, reel.title);
}

/**
 * Status text after a feed loads: skipped count (9.11), Parse_Issue count
 * (10.9), empty github feed (9.16), optional notice, then the announcement.
 */
function feedLoadedStatus(feed: CurrentFeed, notice?: string): string {
  const parts: string[] = [];
  if (feed.skippedCount > 0) {
    parts.push(skippedCountMessage(feed.skippedCount));
  }
  if (feed.issueCount > 0) {
    parts.push(parseIssueCountMessage(feed.issueCount));
  }
  const reels = feed.manifest.reels;
  if (feed.source === "github" && reels.length === 0) {
    parts.push(EMPTY_GITHUB_FEED_MESSAGE);
  }
  if (notice !== undefined && notice !== "") {
    parts.push(notice);
  }
  const announcement = announceAt(reels, 0);
  if (announcement !== undefined) {
    parts.push(announcement);
  }
  return parts.join(STATUS_SEPARATOR);
}

/** State with `feed` as the Current_Feed: filter `all`, first reel active. */
function withFeed(feed: CurrentFeed, notice?: string): StudioState {
  return {
    feed,
    kindFilter: "all",
    activeIndex: 0,
    loadStatus: "idle",
    statusMessage: feedLoadedStatus(feed, notice),
    alertLines: [],
  };
}

/** Initial state for `useReducer`, built from the Demo_Feed by `App`. */
export function initialStudioState(feed: CurrentFeed): StudioState {
  return withFeed(feed);
}

export function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case "load-started":
      return { ...state, loadStatus: "loading", alertLines: [], urlError: undefined };
    case "load-progress":
      return { ...state, statusMessage: fetchProgressMessage(action.progress) };
    case "feed-loaded":
      return withFeed(action.feed, action.notice);
    case "load-failed":
      // The previous Current_Feed is kept (Requirements 9.12–9.15, 10.3, 10.6, 10.8).
      return { ...state, loadStatus: "idle", alertLines: formatLoadError(action.error) };
    case "load-cancelled":
      // The previous Current_Feed is kept (Requirement 9.9).
      return { ...state, loadStatus: "idle", statusMessage: LOAD_CANCELLED_MESSAGE };
    case "url-invalid":
      return { ...state, urlError: action.code };
    case "filter-changed": {
      const reels = visibleReels(state.feed, action.filter);
      const statusMessage =
        announceAt(reels, 0) ??
        (action.filter === "all" ? "" : emptyFilterMessage(KIND_LABELS[action.filter]));
      return { ...state, kindFilter: action.filter, activeIndex: 0, statusMessage };
    }
    case "active-changed": {
      const reels = visibleReels(state.feed, state.kindFilter);
      const activeIndex = clampIndex(action.index, reels.length);
      const statusMessage = announceAt(reels, activeIndex) ?? state.statusMessage;
      return { ...state, activeIndex, statusMessage };
    }
  }
}
