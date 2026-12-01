// The episodes the host posted, newest first: time, a two-line prompt and a
// meta line with the changed-file count and the tool counts. A click opens
// the episode's reel.
import { useState } from "react";
import type { Episode } from "../shared/episode";
import { Codicon } from "./Codicon";
import { itemHoverStyle, listStyle, metaStyle, mutedStyle, promptStyle, rowButtonStyle, sectionTitleStyle } from "./styles";
/** "N files" from the change list, or from the touched files when no diff was taken. */
export function fileCount(episode: Episode): number {
  return episode.changes.length > 0 ? episode.changes.length : episode.files.length;
}
/** "3 files · fsWrite ×2, readFile ×1" style meta text. */
export function episodeMeta(episode: Episode): string {
  const files = fileCount(episode);
  const parts = [`${files} ${files === 1 ? "file" : "files"}`];
  const tools = episode.tools.map((tool) => `${tool.name} ×${tool.count}`).join(", ");
  if (tools !== "") parts.push(tools);
  return parts.join(" · ");
}
function EpisodeItem({ episode, onSelect }: { episode: Episode; onSelect: (episode: Episode) => void }) {
  const [hover, setHover] = useState(false);
  return (
    <li>
      <button
        type="button"
        style={hover ? { ...rowButtonStyle, ...itemHoverStyle } : rowButtonStyle}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onClick={() => onSelect(episode)}
      >
        <div style={mutedStyle}>{new Date(episode.stoppedAt).toLocaleTimeString()}</div>
        <div style={promptStyle} title={episode.prompt ?? undefined}>
          {episode.prompt === null ? <em>(no prompt)</em> : episode.prompt}
        </div>
        <div style={metaStyle}>
          <Codicon name="files" />
          <span>{episodeMeta(episode)}</span>
        </div>
      </button>
    </li>
  );
}
export interface EpisodeListProps {
  episodes: readonly Episode[];
  onSelect: (episode: Episode) => void;
}
export function EpisodeList({ episodes, onSelect }: EpisodeListProps) {
  return (
    <section aria-label="Episodes">
      <h2 style={sectionTitleStyle}>Episodes</h2>
      {episodes.length === 0 ? (
        <p style={mutedStyle}>No episodes yet. Send Kiro a prompt while recording is on.</p>
      ) : (
        <ul style={listStyle}>
          {episodes.map((episode) => (
            <EpisodeItem key={episode.id} episode={episode} onSelect={onSelect} />
          ))}
        </ul>
      )}
    </section>
  );
}
