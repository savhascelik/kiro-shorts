// Recording part of the setup screen: where Kiro work is recorded, with every
// absolute path the chosen scope writes, so the Save button is informed
// consent. Nothing is posted from here.
import type { HookScope } from "../shared/episode";
import type { RecordingScope, ViewState } from "../shared/view-state";
import { Codicon } from "./Codicon";
import { headingStyle, mutedStyle, optionStyle, pathListStyle } from "./styles";
/** What the global recorder writes later, outside the listed home paths. */
export const PER_FOLDER_EPISODES =
  "Then, in each folder where Kiro runs, it saves episodes to .kiro/episodes/ (git-ignored, local), unless that folder records with its own workspace hook.";
export const RESTRICTED_TEXT =
  "This window is in Restricted Mode. Kiro runs no hooks here, so recording, git and AI narration stay off until you trust the workspace.";
const RECORDING_TEXT: Record<RecordingScope, string> = {
  off: "Recording is off.",
  workspace: "Recording: this workspace.",
  global: "Recording: all Kiro windows.",
  both: "Recording: all Kiro windows and this workspace.",
};
/** The absolute paths a setup of `scope` writes, in write order. */
export function scopePaths(state: ViewState, scope: HookScope | null): string[] {
  const { paths } = state;
  if (scope === "global") return [paths.globalRecorder, paths.streamDir, paths.globalHook];
  if (scope === "workspace") {
    return [paths.workspaceRecorder, paths.workspaceHook, paths.workspaceEpisodes].filter(
      (path): path is string => path !== null,
    );
  }
  return [];
}
export interface SetupRecordingProps {
  state: ViewState;
  scope: HookScope | null;
  onScope: (scope: HookScope | null) => void;
}
const CHOICES: { value: HookScope | null; label: string }[] = [
  { value: "global", label: "All Kiro windows (recommended)" },
  { value: "workspace", label: "This workspace only" },
  { value: null, label: "Not now" },
];
export function SetupRecording({ state, scope, onScope }: SetupRecordingProps) {
  const paths = scopePaths(state, scope);
  return (
    <fieldset style={{ border: "none", margin: 0, padding: 0 }}>
      <legend style={headingStyle}>
        <Codicon name="record" />
        Record your Kiro work
      </legend>
      <p style={{ margin: "0 0 6px" }}>
        Kiro Shorts saves each Kiro prompt as a local episode (the redacted prompt, the tools Kiro used and the files it
        changed) and groups them into stories. Everything stays on this machine.
      </p>
      <div style={mutedStyle}>{RECORDING_TEXT[state.recording]}</div>
      {state.restricted ? (
        <p role="note" style={mutedStyle}>
          {RESTRICTED_TEXT}
        </p>
      ) : (
        CHOICES.map((choice) => {
          const disabled = choice.value === "workspace" && !state.canRecordWorkspace;
          return (
            <label key={choice.label} style={optionStyle}>
              <input
                type="radio"
                name="recording-scope"
                checked={scope === choice.value}
                disabled={disabled}
                onChange={() => onScope(choice.value)}
              />
              <span>{choice.label}</span>
              {disabled ? <span style={mutedStyle}>Needs an open folder.</span> : null}
            </label>
          );
        })
      )}
      {paths.length === 0 ? null : (
        <>
          <div style={mutedStyle}>Save writes:</div>
          <ul style={pathListStyle} aria-label="Paths Save writes">
            {paths.map((path) => (
              <li key={path}>{path}</li>
            ))}
          </ul>
          {scope === "global" ? <div style={mutedStyle}>{PER_FOLDER_EPISODES}</div> : null}
        </>
      )}
    </fieldset>
  );
}
