// Recording setup inside the Reels view. The "full" card says what is
// recorded and lists every absolute path each choice writes; pressing a
// button is the user's consent. "compact" is one row after "Not now"; its
// "Set Up" button opens the full card again, so every write is preceded by the paths.
import { useState } from "react";
import type { ViewState } from "../shared/view-state";
import { Codicon } from "./Codicon";
import {
  buttonRowStyle,
  cardStyle,
  compactRowStyle,
  disabledStyle,
  errorStyle,
  headingStyle,
  linkButtonStyle,
  mutedStyle,
  pathListStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
} from "./styles";
import { postToHost } from "./vscode-api";
/** What the global recorder writes later, outside the listed home paths. */
export const PER_FOLDER_EPISODES =
  "Then, in each folder where Kiro runs, it saves episodes to .kiro/episodes/ (git-ignored, local), unless that folder records with its own workspace hook.";
function PathList({ paths }: { paths: readonly string[] }) {
  return (
    <ul style={pathListStyle}>
      {paths.map((path) => (
        <li key={path}>{path}</li>
      ))}
    </ul>
  );
}
function SetupError({ message }: { message: string | null }) {
  return message === null ? null : (
    <p role="alert" style={errorStyle}>
      {message}
    </p>
  );
}
function FullCard({ state, onNotNow }: { state: ViewState; onNotNow: () => void }) {
  const { paths } = state;
  const workspacePaths = [paths.workspaceRecorder, paths.workspaceHook, paths.workspaceEpisodes].filter(
    (path): path is string => path !== null,
  );
  const workspaceStyle = state.canRecordWorkspace
    ? secondaryButtonStyle
    : { ...secondaryButtonStyle, ...disabledStyle };
  return (
    <section style={cardStyle} aria-label="Set up episode recording">
      <h2 style={headingStyle}>
        <Codicon name="record" />
        Record your Kiro prompts
      </h2>
      <p style={{ margin: "0 0 6px" }}>
        Kiro Shorts saves each prompt you send Kiro as an episode: the redacted prompt, the tools Kiro used and the
        files it changed. Everything stays on this machine and nothing is uploaded.
      </p>
      <div style={mutedStyle}>Record All Kiro Windows writes:</div>
      <PathList paths={[paths.globalRecorder, paths.streamDir, paths.globalHook]} />
      <div style={mutedStyle}>{PER_FOLDER_EPISODES}</div>
      {workspacePaths.length === 0 ? null : (
        <>
          <div style={mutedStyle}>This Workspace Only writes:</div>
          <PathList paths={workspacePaths} />
        </>
      )}
      <div style={buttonRowStyle}>
        <button type="button" style={primaryButtonStyle} onClick={() => postToHost({ type: "setup", scope: "global" })}>
          Record All Kiro Windows
        </button>
        <button
          type="button"
          style={workspaceStyle}
          disabled={!state.canRecordWorkspace}
          title={state.canRecordWorkspace ? undefined : "Open a folder in a trusted window first."}
          onClick={() => postToHost({ type: "setup", scope: "workspace" })}
        >
          This Workspace Only
        </button>
        <button type="button" style={linkButtonStyle} onClick={onNotNow}>
          Not now
        </button>
      </div>
      <SetupError message={state.setupError} />
    </section>
  );
}
/**
 * The global consent on its own, for "All windows" while the stream is off:
 * the paths the global recorder writes and the button that is the consent.
 */
export function GlobalConsent({ state }: { state: ViewState }) {
  const { paths } = state;
  return (
    <section style={cardStyle} aria-label="Record all Kiro windows">
      <p style={{ margin: "0 0 6px" }}>
        All windows lists the prompts of every Kiro window on this machine. It needs the global recorder, which
        writes:
      </p>
      <PathList paths={[paths.globalRecorder, paths.streamDir, paths.globalHook]} />
      <p style={{ ...mutedStyle, margin: "0 0 6px" }}>{PER_FOLDER_EPISODES}</p>
      <button type="button" style={primaryButtonStyle} onClick={() => postToHost({ type: "setup", scope: "global" })}>
        Record All Kiro Windows
      </button>
      <SetupError message={state.setupError} />
    </section>
  );
}
function CompactRow({ state, onSetUp }: { state: ViewState; onSetUp: () => void }) {
  return (
    <section aria-label="Episode recording">
      <div style={compactRowStyle}>
        <Codicon name="circle-slash" />
        <span style={{ flex: 1 }}>Recording is off</span>
        <button type="button" style={secondaryButtonStyle} onClick={onSetUp}>
          Set Up
        </button>
      </div>
      <SetupError message={state.setupError} />
    </section>
  );
}
export function OnboardingCard({ state }: { state: ViewState }) {
  const [expanded, setExpanded] = useState(false);
  const notNow = (): void => {
    setExpanded(false);
    postToHost({ type: "dismissOnboarding" });
  };
  if (state.onboarding === "hidden") return null;
  if (state.onboarding === "full" || expanded) return <FullCard state={state} onNotNow={notNow} />;
  return <CompactRow state={state} onSetUp={() => setExpanded(true)} />;
}
