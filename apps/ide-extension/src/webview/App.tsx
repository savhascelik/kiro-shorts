// Root of the Reels view. Posts `ready` once mounted. The list view shows the
// onboarding card, the "This workspace" / "All windows" filter and either
// this window's episodes or the cross-window runs; opening an episode or a
// finished run shows its reel in the detail view.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Episode } from "../shared/episode";
import type { EpisodeReel } from "../shared/episode-reel";
import type { HostMessage } from "../shared/messages";
import type { UiStreamEvent } from "../shared/stream";
import type { ViewState } from "../shared/view-state";
import { EpisodeDetail } from "./EpisodeDetail";
import { EpisodeList } from "./EpisodeList";
import { FilterBar, type ListFilter } from "./FilterBar";
import { OnboardingCard } from "./OnboardingCard";
import { RunList } from "./RunList";
import { groupRuns, type Run } from "./runs";
import { rootStyle } from "./styles";
import { onHostMessage, postToHost } from "./vscode-api";
interface Selected {
  episode: Episode;
  folder: string | null;
}
interface PendingRun {
  sessionId: string;
  at: number;
  folder: string;
}
export const RUN_NOT_FOUND = "No episode file was found for that run. Its window may record only to the stream.";
export function App() {
  const [state, setState] = useState<ViewState | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [stream, setStream] = useState<{ events: UiStreamEvent[]; enabled: boolean }>({ events: [], enabled: false });
  const [filter, setFilter] = useState<ListFilter>("workspace");
  const [selected, setSelected] = useState<Selected | null>(null);
  const [reels, setReels] = useState<ReadonlyMap<string, EpisodeReel | null>>(new Map());
  const [runNotice, setRunNotice] = useState<string | null>(null);
  const pendingRun = useRef<PendingRun | null>(null);
  const open = (episode: Episode, folder: string | null): void => {
    setSelected({ episode, folder });
    if (!reels.has(episode.id)) postToHost({ type: "openEpisode", id: episode.id });
  };
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    const handle = (message: HostMessage): void => {
      switch (message.type) {
        case "state":
          setState(message.state);
          return;
        case "episodes":
          setEpisodes(message.episodes);
          return;
        case "stream":
          setStream({ events: message.events, enabled: message.enabled });
          return;
        case "episodeReel":
          setReels((previous) => new Map(previous).set(message.id, message.reel));
          return;
        case "runEpisode": {
          const pending = pendingRun.current;
          if (pending === null || pending.sessionId !== message.sessionId || pending.at !== message.at) return;
          pendingRun.current = null;
          if (message.episode === null) setRunNotice(RUN_NOT_FOUND);
          else openRef.current(message.episode, pending.folder);
          return;
        }
      }
    };
    const unsubscribe = onHostMessage(handle);
    postToHost({ type: "ready" });
    return unsubscribe;
  }, []);
  const runs = useMemo(() => groupRuns(stream.events), [stream.events]);
  const changeFilter = (next: ListFilter): void => {
    setFilter(next);
    if (next === "all") postToHost({ type: "showAllWindows" });
  };
  const openRun = (run: Run): void => {
    if (run.stoppedAt === null) return;
    setRunNotice(null);
    pendingRun.current = { sessionId: run.sessionId, at: run.stoppedAt, folder: run.folder };
    postToHost({ type: "openRun", sessionId: run.sessionId, at: run.stoppedAt });
  };
  if (selected !== null) {
    return (
      <main style={rootStyle}>
        <EpisodeDetail
          episode={selected.episode}
          reel={reels.get(selected.episode.id)}
          folder={selected.folder}
          onBack={() => setSelected(null)}
        />
      </main>
    );
  }
  return (
    <main style={rootStyle}>
      {state === null ? null : <OnboardingCard state={state} />}
      <FilterBar filter={filter} onChange={changeFilter} />
      {filter === "workspace" ? (
        <EpisodeList episodes={episodes} onSelect={(episode) => open(episode, null)} />
      ) : (
        <RunList runs={runs} enabled={stream.enabled} state={state} notice={runNotice} onOpen={openRun} />
      )}
    </main>
  );
}
