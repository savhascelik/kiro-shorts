// The one-screen setup: recording scope, shorts mode, narrator model,
// language, sound and the channel location on one page. Its Save button is the single consent:
// nothing is posted before it except the Kiro CLI check. Cancel appears when
// the screen was reopened from the gear.
import { useEffect, useState } from "react";
import type { HookScope } from "../shared/episode";
import type { Settings } from "../shared/settings";
import type { RecordingScope, ViewState } from "../shared/view-state";
import { SetupChannel } from "./SetupChannel";
import { SetupNarrator } from "./SetupNarrator";
import { SetupNeural } from "./SetupNeural";
import { SetupRecording } from "./SetupRecording";
import { buttonRowStyle, errorStyle, linkButtonStyle, primaryButtonStyle, rootStyle } from "./styles";
import { postToHost } from "./vscode-api";
export interface SetupScreenProps {
  state: ViewState;
  /** Called after Save posted `saveSetup`. */
  onSaved: () => void;
  /** Null on the first run, when setup must be saved once. */
  onCancel: (() => void) | null;
}
function covers(recording: RecordingScope, scope: HookScope): boolean {
  return recording === "both" || recording === scope;
}
function initialScope(state: ViewState): HookScope | null {
  return state.restricted || state.recording !== "off" ? null : "global";
}
export function SetupScreen({ state, onSaved, onCancel }: SetupScreenProps) {
  const [scope, setScope] = useState<HookScope | null>(() => initialScope(state));
  const [draft, setDraft] = useState<Settings>(() => ({ ...state.settings }));
  const restricted = state.restricted;
  useEffect(() => {
    if (!restricted) postToHost({ type: "checkNarrator" });
  }, [restricted]);
  const installs = scope !== null && !restricted && !covers(state.recording, scope);
  const save = (): void => {
    postToHost({ type: "saveSetup", settings: draft, scope: installs ? scope : null });
    onSaved();
  };
  return (
    <main style={{ ...rootStyle, overflowY: "auto", maxHeight: "100vh", boxSizing: "border-box" }} aria-label="Kiro Shorts setup">
      <SetupRecording state={state} scope={restricted ? null : scope} onScope={setScope} />
      <SetupNarrator state={state} draft={draft} onDraft={setDraft} />
      <SetupNeural draft={draft} onDraft={setDraft} />
      <SetupChannel draft={draft} onDraft={setDraft} />
      {state.setupError === null ? null : (
        <p role="alert" style={errorStyle}>
          {state.setupError}
        </p>
      )}
      <div style={buttonRowStyle}>
        <button type="button" style={primaryButtonStyle} onClick={save}>
          {installs ? "Save and start recording" : "Save"}
        </button>
        {onCancel === null ? null : (
          <button type="button" style={linkButtonStyle} onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </main>
  );
}
