// Root of the channel page in the editor area. Posts `ready` once mounted;
// keeps the view state, the channel entries and the host's answer for each
// short. Shows the filtered thumbnail grid, or the large player while a
// queue plays (a card plays the filtered grid from that card, Play all from
// the first).
import { useEffect, useState } from "react";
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
import { createQueue, type PlayQueue } from "./play-queue";
export function ChannelApp() {
  const [state, setState] = useState<ViewState | null>(null);
  const [entries, setEntries] = useState<ChannelEntry[] | null>(null);
  const [shorts, setShorts] = useState<ReadonlyMap<string, ShortEntry>>(new Map());
  const [filter, setFilter] = useState<ChannelFilter>("here");
  const [queue, setQueue] = useState<PlayQueue<ChannelEntry> | null>(null);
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
        default:
          return;
      }
    };
    const unsubscribe = onHostMessage(handle);
    postToHost({ type: "ready" });
    return unsubscribe;
  }, []);
  if (state === null || entries === null) {
    return (
      <main style={channelPageStyle} aria-label="Kiro Shorts channel">
        <p style={mutedStyle}>Loading the channel…</p>
      </main>
    );
  }
  if (queue !== null) {
    return (
      <ChannelPlayer
        queue={queue}
        shorts={shorts}
        settings={state.settings}
        restricted={state.restricted}
        onQueue={setQueue}
        onClose={() => setQueue(null)}
      />
    );
  }
  const shown = filter === "here" ? entries.filter((entry) => entry.here) : entries;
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
        showFolder={filter === "all"}
        onPick={(index) => setQueue(createQueue(shown, index))}
        empty={filter === "here" ? "No shorts of this workspace yet." : "No shorts yet."}
      />
    </main>
  );
}
