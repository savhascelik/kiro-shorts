// Root of the Reels view. Posts `ready` once mounted, then renders the
// recording state (onboarding card) and the episode list the host posts.
import { useEffect, useState } from "react";
import type { Episode } from "../shared/episode";
import type { ViewState } from "../shared/view-state";
import { EpisodeList } from "./EpisodeList";
import { OnboardingCard } from "./OnboardingCard";
import { rootStyle } from "./styles";
import { onHostMessage, postToHost } from "./vscode-api";
export function App() {
  const [state, setState] = useState<ViewState | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  useEffect(() => {
    const unsubscribe = onHostMessage((message) => {
      if (message.type === "state") setState(message.state);
      else if (message.type === "episodes") setEpisodes(message.episodes);
    });
    postToHost({ type: "ready" });
    return unsubscribe;
  }, []);
  return (
    <main style={rootStyle}>
      {state === null ? null : <OnboardingCard state={state} />}
      <EpisodeList episodes={episodes} />
    </main>
  );
}
