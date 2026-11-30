/**
 * Reel_Playlist: a YouTube-style list of the Visible_Reels beside the
 * Feed_View. Each item shows a still thumbnail, the Kind_Label, the title,
 * and the duration; the Active_Reel's item carries `aria-current="true"`.
 *
 * - Activating an item makes its Reel the Active_Reel; the Feed_View then
 *   scrolls to it.
 * - When the Active_Reel changes, the list scrolls its item into view. It sets
 *   the list's own `scrollTop` instead of calling `scrollIntoView`, so it never
 *   interrupts the Feed_View's smooth scroll. The first render is skipped.
 * - Thumbnails wait for the Highlighter; a failed one gives plain code.
 * - The playlist is hidden on narrow screens by CSS; the Feed_View and the
 *   Filter_Tabs stay usable there.
 */
import { useEffect, useRef } from "react";
import type { Reel } from "@kiro-shorts/core-parser";
import { KIND_LABELS } from "../feed/kind-labels";
import { REEL_FPS } from "../reels/constants";
import { PERSONA_STYLES } from "../reels/persona-styles";
import type { HighlighterState } from "../reels/use-highlighter";
import { ReelErrorBoundary } from "./ReelErrorBoundary";
import { ReelThumbnail } from "./ReelThumbnail";

/** Visible text on the Active_Reel's item. */
export const NOW_PLAYING_LABEL = "Now playing";

/** A Reel duration as `m:ss`, from its frame count. */
export function formatReelDuration(durationInFrames: number): string {
  const seconds = Math.max(Math.round(durationInFrames / REEL_FPS), 0);
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Path of the Reel's first code Scene, which tells apart Reels of one commit. */
export function reelCodePath(reel: Reel): string | undefined {
  return reel.scenes.find((scene) => scene.kind === "code" && scene.path !== undefined)?.path;
}

/** Selector of the playlist item at `index`. */
function itemSelector(index: number): string {
  return `[data-playlist-index="${index}"]`;
}

export interface ReelPlaylistProps {
  /** The Visible_Reels, in feed order. */
  reels: readonly Reel[];
  /** Index of the Active_Reel within `reels`. */
  activeIndex: number;
  /** Highlighter load state from App's single `useHighlighter()` call. */
  highlighter: HighlighterState;
  /** Called with the index of the activated item. */
  onSelect(index: number): void;
  /** True to jump instead of scrolling smoothly. */
  reducedMotion?: boolean;
}

export function ReelPlaylist({
  reels,
  activeIndex,
  highlighter,
  onSelect,
  reducedMotion = false,
}: ReelPlaylistProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>(itemSelector(activeIndex));
    if (list == null || item == null || typeof list.scrollTo !== "function") {
      return;
    }
    const top = item.offsetTop;
    const bottom = top + item.offsetHeight;
    const behavior = reducedMotion ? "auto" : "smooth";
    if (top < list.scrollTop) {
      list.scrollTo({ top, behavior });
    } else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTo({ top: bottom - list.clientHeight, behavior });
    }
    // `reducedMotion` only picks the behavior; a preference change alone must not scroll.
  }, [activeIndex, reels]);

  const ready = highlighter.status === "ready" ? (highlighter.highlighter ?? null) : null;

  return (
    <nav className="playlist" aria-label="Playlist">
      <ol className="playlist__list" ref={listRef}>
        {reels.map((reel, index) => {
          const active = index === activeIndex;
          const path = reelCodePath(reel);
          return (
            <li key={reel.id}>
              <button
                type="button"
                className="playlist-item"
                aria-current={active ? "true" : undefined}
                data-playlist-index={index}
                onClick={() => onSelect(index)}
              >
                <span className="playlist-item__thumb">
                  <span className="playlist-item__frame" aria-hidden="true">
                    {highlighter.status === "loading" ? null : (
                      // `false` (not `null`) so the boundary renders an empty frame, not its alert.
                      <ReelErrorBoundary fallback={false}>
                        <ReelThumbnail reel={reel} highlighter={ready} />
                      </ReelErrorBoundary>
                    )}
                  </span>
                  <span className="playlist-item__duration">
                    {formatReelDuration(reel.durationInFrames)}
                  </span>
                </span>
                <span className="playlist-item__body">
                  <span className="playlist-item__kind">{KIND_LABELS[reel.kind]}</span>
                  {reel.persona === undefined ? null : (
                    <span
                      className="playlist-item__persona"
                      style={{ color: PERSONA_STYLES[reel.persona].accent }}
                    >
                      {PERSONA_STYLES[reel.persona].label}
                    </span>
                  )}
                  <span className="playlist-item__title">{reel.title}</span>
                  {path === undefined ? null : (
                    <span className="playlist-item__path">{path}</span>
                  )}
                  {active ? <span className="playlist-item__now">{NOW_PLAYING_LABEL}</span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
