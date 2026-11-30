// The newest episodes delivered by the host. Each `episode` message is
// acknowledged with `episodeAck` the moment it arrives, before React renders,
// so the host's Stop-to-webview latency excludes render time.
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { Episode } from "../shared/episode";
import { onHostMessage, postToHost } from "./vscode-api";
export const MAX_LISTED_EPISODES = 10;
export const MAX_PROMPT_CHARS = 200;
/** Adds `episode` (replacing one with the same id), newest first, capped. */
export function mergeEpisode(list: readonly Episode[], episode: Episode): Episode[] {
  return [episode, ...list.filter((item) => item.id !== episode.id)]
    .sort((a, b) => b.stoppedAt - a.stoppedAt)
    .slice(0, MAX_LISTED_EPISODES);
}
function cut(text: string): string {
  return text.length > MAX_PROMPT_CHARS ? `${text.slice(0, MAX_PROMPT_CHARS)}…` : text;
}
const ITEM_STYLE: CSSProperties = {
  borderTop: "1px solid var(--vscode-panel-border, #444)",
  padding: "8px 0",
};
const MUTED_STYLE: CSSProperties = { opacity: 0.75, fontSize: 12 };
const BADGE_STYLE: CSSProperties = {
  marginLeft: 8,
  padding: "0 6px",
  borderRadius: 8,
  fontSize: 11,
  background: "var(--vscode-badge-background, #555)",
  color: "var(--vscode-badge-foreground, #fff)",
};
function EpisodeItem({ episode }: { episode: Episode }) {
  const tools = episode.tools.map((tool) => `${tool.name} ×${tool.count}`).join(", ");
  const changed =
    episode.changes.length > 0
      ? episode.changes.map((change) => `${change.status} ${change.path}`)
      : episode.files;
  return (
    <li style={ITEM_STYLE}>
      <div style={MUTED_STYLE}>
        {new Date(episode.stoppedAt).toLocaleTimeString()}
        {episode.synthetic ? <span style={BADGE_STYLE}>synthetic</span> : null}
      </div>
      <div style={{ whiteSpace: "pre-wrap", margin: "4px 0" }}>
        {episode.prompt === null ? <em>(no prompt)</em> : cut(episode.prompt)}
      </div>
      {tools === "" ? null : <div style={MUTED_STYLE}>Tools: {tools}</div>}
      {changed.length === 0 ? null : (
        <ul style={{ ...MUTED_STYLE, margin: "4px 0", paddingLeft: 16 }}>
          {changed.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </li>
  );
}
export function EpisodeList() {
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  useEffect(
    () =>
      onHostMessage((message) => {
        if (message.type !== "episode") return;
        postToHost({ type: "episodeAck", id: message.episode.id, webviewReceivedAt: Date.now() });
        setEpisodes((list) => mergeEpisode(list, message.episode));
      }),
    [],
  );
  return (
    <section>
      <h2 style={{ fontSize: 14, margin: "16px 0 4px" }}>Episodes</h2>
      {episodes.length === 0 ? (
        <p style={MUTED_STYLE}>No episodes yet. Send Kiro a prompt with recording set up.</p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {episodes.map((episode) => (
            <EpisodeItem key={episode.id} episode={episode} />
          ))}
        </ul>
      )}
    </section>
  );
}
