// Root of the Reels view. Posts `ready` once mounted. Shows the one-screen
// setup until it was saved once or while the gear reopened it, else the
// story feed (or why it is empty, or that the stories are still being read
// before the host posts the first cards). Keeps the latest story cards, the
// host's answer for each story's short, the stories whose new short is
// not seen yet (the feed's New short cue) and the starred ids.
import { useCallback, useEffect, useRef, useState } from "react";
import type { HostMessage } from "../shared/messages";
import type { StoryCard } from "../shared/story";
import type { ViewState } from "../shared/view-state";
import { EmptyFeed, type EmptyReason } from "./EmptyFeed";
import { Feed } from "./Feed";
import type { ShortEntry } from "./FeedItem";
import { SetupScreen } from "./SetupScreen";
import { onHostMessage, postToHost } from "./vscode-api";
function emptyReason(state: ViewState, stories: readonly StoryCard[] | null): EmptyReason | null {
  if (state.settings.shorts === "off" && !state.demo) return "shorts-off";
  if (stories === null) return "loading";
  if (stories.length > 0) return null;
  return state.recording === "off" ? "recording-off" : "nothing-yet";
}
/** Most fresh story ids the cue keeps. */
export const MAX_FRESH = 5;
export function App() {
  const [state, setState] = useState<ViewState | null>(null);
  const [stories, setStories] = useState<StoryCard[] | null>(null);
  const [shorts, setShorts] = useState<ReadonlyMap<string, ShortEntry>>(new Map());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [fresh, setFresh] = useState<readonly string[]>([]);
  const [starred, setStarred] = useState<ReadonlySet<string>>(new Set());
  const freshSeen = useCallback((ids: readonly string[]) => {
    setFresh((previous) => (previous.some((id) => ids.includes(id)) ? previous.filter((id) => !ids.includes(id)) : previous));
  }, []);
  /** Save was pressed: the next state closes the screen unless it reports a setup error. */
  const saving = useRef(false);
  const wasDemo = useRef(false);
  useEffect(() => {
    const handle = (message: HostMessage): void => {
      switch (message.type) {
        case "state":
          setState(message.state);
          // Entering Demo mode leaves the setup screen once; later state updates keep it open.
          if (message.state.demo && !wasDemo.current) setSettingsOpen(false);
          wasDemo.current = message.state.demo;
          if (saving.current) {
            saving.current = false;
            if (message.state.setupError === null) setSettingsOpen(false);
          }
          return;
        case "stories":
          setStories(message.stories);
          return;
        case "short":
          setShorts((previous) =>
            new Map(previous).set(message.storyId, { short: message.short, writing: message.writing }),
          );
          return;
        case "showSettings":
          setSettingsOpen(true);
          return;
        case "newShort":
          setFresh((previous) => [message.id, ...previous.filter((id) => id !== message.id)].slice(0, MAX_FRESH));
          return;
        case "starred":
          setStarred(new Set(message.ids));
          return;
      }
    };
    const unsubscribe = onHostMessage(handle);
    postToHost({ type: "ready" });
    return unsubscribe;
  }, []);
  if (state === null) return null;
  if ((!state.setupDone && !state.demo) || settingsOpen) {
    return (
      <SetupScreen
        state={state}
        onSaved={() => {
          saving.current = true;
        }}
        onCancel={state.setupDone ? () => setSettingsOpen(false) : null}
      />
    );
  }
  const reason = emptyReason(state, stories);
  if (reason !== null || stories === null) {
    return <EmptyFeed reason={reason ?? "loading"} onOpenSettings={() => setSettingsOpen(true)} />;
  }
  return (
    <Feed
      cards={stories}
      shorts={shorts}
      settings={state.settings}
      restricted={state.restricted}
      onSettings={() => setSettingsOpen(true)}
      fresh={fresh}
      onFreshSeen={freshSeen}
      starred={starred}
      demo={state.demo}
    />
  );
}
