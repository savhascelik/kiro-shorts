// The full-height vertical feed: one story at a time. ArrowUp/ArrowDown,
// PageUp/PageDown, Home, End and the wheel (one move per 400 ms) change the
// story; Space plays or pauses. Keys are ignored while the history drawer
// is open. Asks the host for each story's short as it comes into view. A New
// short cue on top leads to fresh stories that are not on screen; reaching a
// fresh story, or dismissing the cue, marks it seen.
import { useCallback, useEffect, useRef, useState, type WheelEvent } from "react";
import type { PlayerRef } from "@kiro-shorts/reel-player";
import type { Settings } from "../shared/settings";
import type { StoryCard } from "../shared/story";
import { DemoBanner } from "./DemoBanner";
import { FeedItem, type ShortEntry } from "./FeedItem";
import { HistoryDrawer } from "./HistoryDrawer";
import { NewShortCue } from "./NewShortCue";
import { feedStyle } from "./styles";
import { postToHost } from "./vscode-api";
/** One wheel gesture moves at most one story in this time. */
export const WHEEL_LOCK_MS = 400;
export interface FeedProps {
  cards: readonly StoryCard[];
  shorts: ReadonlyMap<string, ShortEntry>;
  settings: Settings;
  /** Restricted Mode: the rail's Narrate in Kiro chat is disabled. */
  restricted: boolean;
  /** The top bar's Settings button: opens the setup screen. */
  onSettings: () => void;
  /** Ids of stories whose short became ready since the user last saw them, newest first. */
  fresh?: readonly string[];
  /** The user saw (or dismissed) these fresh stories. */
  onFreshSeen?: (ids: readonly string[]) => void;
  /** Ids of the starred shorts. */
  starred?: ReadonlySet<string>;
  /** Demo mode: the feed shows the bundled demo shorts, which have no story to act on. */
  demo?: boolean;
}
const NO_FRESH: readonly string[] = [];
const NO_STARS: ReadonlySet<string> = new Set();
const FORM_FIELD = /^(INPUT|SELECT|TEXTAREA)$/;
export function Feed({ cards, shorts, settings, restricted, onSettings, fresh = NO_FRESH, onFreshSeen, starred = NO_STARS, demo = false }: FeedProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [muted, setMuted] = useState(false);
  const player = useRef<PlayerRef>(null);
  const wheelAt = useRef(-Infinity);
  /** The `endedAt` each story's short was asked for (or pushed) at. */
  const askedAt = useRef(new Map<string, number>());
  const found = cards.findIndex((card) => card.id === activeId);
  const index = found < 0 ? 0 : found;
  const card = cards[index];
  const go = useCallback(
    (next: number) => {
      const clamped = Math.min(Math.max(next, 0), cards.length - 1);
      setActiveId(cards[clamped]?.id ?? null);
    },
    [cards],
  );
  const closeDrawer = useCallback(() => setDrawer(false), []);
  const cueCards = fresh
    .filter((id) => id !== card?.id)
    .map((id) => cards.find((entry) => entry.id === id))
    .filter((entry): entry is StoryCard => entry !== undefined);
  useEffect(() => {
    if (card !== undefined && fresh.includes(card.id)) onFreshSeen?.([card.id]);
  }, [card, fresh, onFreshSeen]);
  useEffect(() => {
    if (card === undefined) return;
    const asked = askedAt.current.get(card.id);
    if (asked === card.endedAt) return;
    askedAt.current.set(card.id, card.endedAt);
    // A short the host pushed unasked is current; a story that grew ends later, so it is asked for again.
    if (asked === undefined && shorts.has(card.id)) return;
    postToHost({ type: "openStory", id: card.id });
  }, [card, shorts]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (drawer) return;
      const target = event.target instanceof HTMLElement ? event.target.tagName : "";
      if (FORM_FIELD.test(target)) return;
      switch (event.key) {
        case "ArrowDown":
        case "PageDown":
          go(index + 1);
          break;
        case "ArrowUp":
        case "PageUp":
          go(index - 1);
          break;
        case "Home":
          go(0);
          break;
        case "End":
          go(cards.length - 1);
          break;
        case " ":
          if (target === "BUTTON") return;
          player.current?.toggle();
          break;
        default:
          return;
      }
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer, go, index, cards.length]);
  const onWheel = (event: WheelEvent<HTMLDivElement>): void => {
    if (drawer || event.deltaY === 0) return;
    const now = Date.now();
    if (now - wheelAt.current < WHEEL_LOCK_MS) return;
    wheelAt.current = now;
    go(index + (event.deltaY > 0 ? 1 : -1));
  };
  return (
    <div style={feedStyle} onWheel={onWheel} role="region" aria-label="Kiro Shorts feed" data-index={index}>
      {demo ? <DemoBanner /> : null}
      <NewShortCue
        cards={cueCards}
        onOpen={(picked) => setActiveId(picked.id)}
        onDismiss={() => onFreshSeen?.(fresh.filter((id) => id !== card?.id))}
      />
      {card === undefined ? null : (
        <FeedItem
          key={card.id}
          card={card}
          entry={shorts.get(card.id)}
          settings={settings}
          restricted={restricted}
          starred={starred.has(card.id)}
          local={!demo}
          player={player}
          muted={muted}
          onMute={() => setMuted((value) => !value)}
          onHistory={() => setDrawer((open) => !open)}
          onChannel={() => postToHost({ type: "openChannel" })}
          onSettings={onSettings}
          onEnded={() => postToHost({ type: "watched", id: card.id })}
        />
      )}
      {drawer ? (
        <HistoryDrawer
          cards={cards}
          activeId={card?.id ?? null}
          onPick={(picked) => {
            go(picked);
            setDrawer(false);
          }}
          onClose={closeDrawer}
        />
      ) : null}
    </div>
  );
}
