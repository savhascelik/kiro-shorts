// The channel's large player: one queued short at a time, sized to the page,
// with Back to grid, Previous, Next, Delete short and Fullscreen. Keys: ArrowLeft and
// ArrowRight move in the queue, as does the wheel (one move per 400 ms), Space plays or pauses, F toggles fullscreen,
// Escape leaves fullscreen, else returns to the grid. A short that plays to
// its end is marked watched and the next one starts; after the last one the
// grid returns. Asks the host for each short as it comes up.
import { useCallback, useEffect, useRef, useState, type WheelEvent } from "react";
import type { PlayerRef } from "@kiro-shorts/reel-player";
import type { ChannelEntry } from "../../shared/channel";
import type { Settings } from "../../shared/settings";
import { Codicon } from "../Codicon";
import { WHEEL_LOCK_MS } from "../Feed";
import { FeedItem, type ShortEntry } from "../FeedItem";
import { disabledStyle, iconButtonStyle } from "../styles";
import { postToHost } from "../vscode-api";
import { counterStyle, playerBarStyle, playerPageStyle, theaterStyle } from "./channel-styles";
import { currentItem, isDone, nextQueue, previousQueue, type PlayQueue } from "./play-queue";
import { useFullscreen } from "./use-fullscreen";
export interface ChannelPlayerProps {
  queue: PlayQueue<ChannelEntry>;
  shorts: ReadonlyMap<string, ShortEntry>;
  settings: Settings;
  restricted: boolean;
  onQueue: (queue: PlayQueue<ChannelEntry>) => void;
  /** Back to the grid. */
  onClose: () => void;
  /** Ids of the starred shorts. */
  starred: ReadonlySet<string>;
  /** Deletes the cached short of story `id` (the page moves on to the next one). */
  onDelete: (id: string) => void;
}
const FORM_FIELD = /^(INPUT|SELECT|TEXTAREA)$/;
function BarButton({ icon, label, disabled = false, onClick }: { icon: string; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      style={disabled ? { ...iconButtonStyle, ...disabledStyle } : iconButtonStyle}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Codicon name={icon} />
      {label}
    </button>
  );
}
export function ChannelPlayer({ queue, shorts, settings, restricted, onQueue, onClose, starred, onDelete }: ChannelPlayerProps) {
  const stage = useRef<HTMLDivElement>(null);
  const player = useRef<PlayerRef>(null);
  const [muted, setMuted] = useState(false);
  const fullscreen = useFullscreen(stage);
  const asked = useRef(new Set<string>());
  const wheelAt = useRef(-Infinity);
  const entry = currentItem(queue);
  const id = entry?.card.id;
  useEffect(() => {
    if (id === undefined || asked.current.has(id)) return;
    asked.current.add(id);
    postToHost({ type: "openStory", id });
  }, [id]);
  const go = useCallback((next: PlayQueue<ChannelEntry>) => (isDone(next) ? onClose() : onQueue(next)), [onClose, onQueue]);
  const onEnded = useCallback((): void => {
    if (id !== undefined) postToHost({ type: "watched", id });
    go(nextQueue(queue));
  }, [go, id, queue]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target instanceof HTMLElement ? event.target.tagName : "";
      if (FORM_FIELD.test(target)) return;
      switch (event.key) {
        case "ArrowLeft":
          go(previousQueue(queue));
          break;
        case "ArrowRight":
          go(nextQueue(queue));
          break;
        case " ":
          if (target === "BUTTON") return;
          player.current?.toggle();
          break;
        case "f":
        case "F":
          fullscreen.toggle();
          break;
        case "Escape":
          if (fullscreen.active) fullscreen.exit();
          else onClose();
          break;
        default:
          return;
      }
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen, go, onClose, queue]);
  const onWheel = (event: WheelEvent<HTMLDivElement>): void => {
    if (event.deltaY === 0) return;
    const now = Date.now();
    if (now - wheelAt.current < WHEEL_LOCK_MS) return;
    wheelAt.current = now;
    go(event.deltaY > 0 ? nextQueue(queue) : previousQueue(queue));
  };
  if (entry === undefined || id === undefined) return null;
  return (
    <div
      ref={stage}
      style={fullscreen.theater ? theaterStyle : playerPageStyle}
      onWheel={onWheel}
      role="region"
      aria-label="Channel player"
    >
      <div style={playerBarStyle} role="toolbar" aria-label="Playback">
        <BarButton icon="arrow-left" label="Back to grid" onClick={onClose} />
        <span style={counterStyle}>
          {queue.index + 1} / {queue.items.length}
        </span>
        <BarButton icon="chevron-left" label="Previous" disabled={queue.index === 0} onClick={() => go(previousQueue(queue))} />
        <BarButton icon="chevron-right" label="Next" onClick={() => go(nextQueue(queue))} />
        <BarButton icon="trash" label="Delete short" onClick={() => onDelete(id)} />
        <BarButton
          icon={fullscreen.active ? "screen-normal" : "screen-full"}
          label={fullscreen.active ? "Exit fullscreen" : "Fullscreen"}
          onClick={fullscreen.toggle}
        />
      </div>
      <FeedItem
        key={id}
        card={entry.card}
        entry={shorts.get(id)}
        settings={settings}
        restricted={restricted}
        local={entry.local}
        starred={starred.has(id)}
        player={player}
        muted={muted}
        onMute={() => setMuted((value) => !value)}
        onHistory={null}
        onChannel={null}
        onSettings={() => postToHost({ type: "openSettings" })}
        onEnded={onEnded}
      />
    </div>
  );
}
