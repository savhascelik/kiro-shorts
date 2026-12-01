// The changed files of an episode, the readable path through a reel in a
// narrow side bar. Each row is a button (click, Enter or Space) that asks the
// host to open the file at its first changed line.
import { useState } from "react";
import { Codicon } from "./Codicon";
import {
  ellipsisStyle,
  fileRowStyle,
  itemHoverStyle,
  listStyle,
  monoStyle,
  mutedStyle,
  sectionTitleStyle,
} from "./styles";
import { postToHost } from "./vscode-api";
/** One row: an `EpisodeFile`, or an episode change without line and counts. */
export interface ChangedFile {
  status: string;
  path: string;
  line?: number | null;
  added?: number;
  removed?: number;
}
function FileRow({ episodeId, file }: { episodeId: string; file: ChangedFile }) {
  const [hover, setHover] = useState(false);
  const line = file.line ?? null;
  const open = (): void => postToHost({ type: "openFile", episodeId, path: file.path, line });
  return (
    <li>
      <button
        type="button"
        style={hover ? { ...fileRowStyle, ...itemHoverStyle } : fileRowStyle}
        title={line === null ? `Open ${file.path}` : `Open ${file.path} at line ${line}`}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onClick={open}
      >
        <span style={{ ...monoStyle, ...mutedStyle }}>{file.status}</span>
        <span style={{ ...ellipsisStyle, ...monoStyle }}>{file.path}</span>
        {line === null ? null : <span style={mutedStyle}>{`line ${line}`}</span>}
        {file.added === undefined || file.removed === undefined ? null : (
          <span style={mutedStyle}>{`+${file.added} -${file.removed}`}</span>
        )}
      </button>
    </li>
  );
}
export function ChangedFiles({ episodeId, files }: { episodeId: string; files: readonly ChangedFile[] }) {
  return (
    <section aria-label="Changed files">
      <h3 style={{ ...sectionTitleStyle, display: "flex", alignItems: "center", gap: 4 }}>
        <Codicon name="files" />
        Changed files
      </h3>
      {files.length === 0 ? (
        <p style={mutedStyle}>Kiro changed no files in this episode.</p>
      ) : (
        <ul style={listStyle}>
          {files.map((file) => (
            <FileRow key={`${file.status}:${file.path}`} episodeId={episodeId} file={file} />
          ))}
        </ul>
      )}
    </section>
  );
}
