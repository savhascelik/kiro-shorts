// Root of the channel page in the editor area. Posts `ready` once mounted;
// keeps the view state, the channel entries, the starred ids and the host's
// answer for each short. Shows the filtered thumbnail grid, or the large
// player while a queue plays (a card plays the filtered grid from that card,
// Play all from the first). Delete leaves the grid (or moves the player on)
// at once and shows an Undo notice; the host reposts the entries.
import { useCallback, useEffect, useState } from "react";
import type { ChannelEntry } from "../../shared/channel";
import type { HostMessage } from "../../shared/messages";
import type { ViewState } from "../../shared/view-state";
import type { ShortEntry } from "../FeedItem";
import { mutedStyle } from "../styles";
import { onHostMessage, postToHost } from "../vscode-api";
import { ChannelFilters, type ChannelFilter } from "./ChannelFilters";
import { ChannelGrid } from "./ChannelGrid";
import { ChannelPlayer } from "./ChannelPlayer";
import { channelHeadingStyle, channelPageStyle } from "./channel-styles";
import { createQueue, currentItem, dropCurrent, isDone, type PlayQueue } from "./play-queue";
import { UndoNotice } from "./UndoNotice";
const EMPTY: Readonly<Record<ChannelFilter, string>> = {
  here: "No shorts of this workspace yet.",
  all: "No shorts yet.",
  starred: "No starred shorts yet. Star a short to keep it here.",
};
function filtered(entries: readonly ChannelEntry[], filter: ChannelFilter, starred: ReadonlySet<string>): ChannelEntry[] {
  if (filter === "here") return entries.filter((entry) => entry.here);
  return filter === "starred" ? entries.filter((entry) => starred.has(entry.card.id)) : [...entries];
}
export function ChannelApp() {
  const [state, setState] = useState<ViewState | null>(null);
  const [entries, setEntries] = useState<ChannelEntry[] | null>(null);
  const [shorts, setShorts] = useState<ReadonlyMap<string, ShortEntry>>(new Map());
  const [starred, setStarred] = useState<ReadonlySet<string>>(new Set());
  const [filter, setFilter] = useState<ChannelFilter>("here");
  const [queue, setQueue] = useState<PlayQueue<ChannelEntry> | null>(null);
  /** The story whose short was just deleted (the Undo notice shows). */
  const [deleted, setDeleted] = useState<string | null>(null);
  useEffect(() => {
    const handle = (message: HostMessage): void => {
      switch (message.type) {
        case "state":
          setState(message.state);
          return;
        case "channel":
          setEntries(message.entries);
          return;
        case "short":
          setShorts((previous) =>
            new Map(previous).set(message.storyId, { short: message.short, writing: message.writing }),
          );
          return;
        case "starred":
          setStarred(new Set(message.ids));
          return;
        default:
          return;
      }
    };
    const unsubscribe = onHostMessage(handle);
    postToHost({ type: "ready" });
    return unsubscribe;
  }, []);
  const star = useCallback((id: string, on: boolean) => postToHost({ type: "star", id, on }), []);
  const remove = useCallback((id: string) => {
    postToHost({ type: "deleteShort", id });
    setDeleted(id);
    setEntries((previous) => previous?.filter((entry) => entry.card.id !== id) ?? previous);
    setQueue((previous) => {
      if (previous === null || currentItem(previous)?.card.id !== id) return previous;
      const next = dropCurrent(previous);
      return isDone(next) ? null : next;
    });
  }, []);
  const undo = useCallback(() => {
    if (deleted !== null) postToHost({ type: "undoDelete", id: deleted });
    setDeleted(null);
  }, [deleted]);
  const dismiss = useCallback(() => setDeleted(null), []);
  const notice = deleted === null ? null : <UndoNotice key={deleted} onUndo={undo} onDone={dismiss} />;
  if (state === null || entries === null) {
    return (
      <main style={channelPageStyle} aria-label="Kiro Shorts channel">
        <p style={mutedStyle}>Loading the channel…</p>
      </main>
    );
  }
  if (queue !== null) {
    return (
      <>
        <ChannelPlayer
          queue={queue}
          shorts={shorts}
          settings={state.settings}
          restricted={state.restricted}
          onQueue={setQueue}
          onClose={() => setQueue(null)}
          starred={starred}
          onDelete={remove}
        />
        {notice}
      </>
    );
  }
  const shown = filtered(entries, filter, starred);
  return (
    <main style={channelPageStyle} aria-label="Kiro Shorts channel">
      <h1 style={channelHeadingStyle}>Kiro Shorts Channel</h1>
      <ChannelFilters
        filter={filter}
        onFilter={setFilter}
        canPlay={shown.length > 0}
        onPlayAll={() => setQueue(createQueue(shown, 0))}
      />
      <ChannelGrid
        entries={shown}
        showFolder={filter !== "here"}
        starred={starred}
        onPick={(index) => setQueue(createQueue(shown, index))}
        onStar={star}
        onDelete={remove}
        empty={EMPTY[filter]}
      />
      {notice}
    </main>
  );
}
