// "All windows": prompt runs of every Kiro window from the central stream,
// newest first. A finished run opens its reel when the host finds its
// episode file. Without the stream it offers the global consent instead.
import { useState } from "react";
import type { ViewState } from "../shared/view-state";
import { Codicon } from "./Codicon";
import { GlobalConsent } from "./OnboardingCard";
import type { Run } from "./runs";
import {
  itemHoverStyle,
  itemStyle,
  listStyle,
  metaStyle,
  mutedStyle,
  promptStyle,
  rowButtonStyle,
  sectionTitleStyle,
} from "./styles";
export interface RunListProps {
  runs: readonly Run[];
  enabled: boolean;
  state: ViewState | null;
  /** Set after an `openRun` whose episode file was not found. */
  notice: string | null;
  onOpen: (run: Run) => void;
}
function runMeta(run: Run): string {
  const tools = `${run.toolCount} ${run.toolCount === 1 ? "tool" : "tools"}`;
  const files = `${run.fileCount} ${run.fileCount === 1 ? "file" : "files"}`;
  return `${tools} · ${files}`;
}
function RunBody({ run }: { run: Run }) {
  return (
    <>
      <div style={metaStyle}>
        <Codicon name="folder" />
        <span>{run.folder}</span>
        <span>·</span>
        <span>{run.stoppedAt === null ? "running" : new Date(run.stoppedAt).toLocaleTimeString()}</span>
      </div>
      <div style={promptStyle} title={run.prompt ?? undefined}>
        {run.prompt === null ? <em>(no prompt)</em> : run.prompt}
      </div>
      <div style={mutedStyle}>{runMeta(run)}</div>
    </>
  );
}
function RunItem({ run, onOpen }: { run: Run; onOpen: (run: Run) => void }) {
  const [hover, setHover] = useState(false);
  if (run.stoppedAt === null) {
    return (
      <li style={itemStyle} aria-busy="true">
        <RunBody run={run} />
      </li>
    );
  }
  return (
    <li>
      <button
        type="button"
        style={hover ? { ...rowButtonStyle, ...itemHoverStyle } : rowButtonStyle}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onClick={() => onOpen(run)}
      >
        <RunBody run={run} />
      </button>
    </li>
  );
}
export function RunList({ runs, enabled, state, notice, onOpen }: RunListProps) {
  if (!enabled) {
    return (
      <section aria-label="All windows">
        <h2 style={sectionTitleStyle}>All windows</h2>
        {state === null ? null : <GlobalConsent state={state} />}
      </section>
    );
  }
  return (
    <section aria-label="All windows">
      <h2 style={sectionTitleStyle}>All windows</h2>
      {notice === null ? null : (
        <p role="status" style={mutedStyle}>
          {notice}
        </p>
      )}
      {runs.length === 0 ? (
        <p style={mutedStyle}>No prompt runs in the last 24 hours.</p>
      ) : (
        <ul style={listStyle}>
          {runs.map((run) => (
            <RunItem key={`${run.sessionId}:${run.startedAt}`} run={run} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </section>
  );
}
