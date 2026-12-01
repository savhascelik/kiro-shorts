// The "Neural English voice" choice and the Demo mode entry of the setup
// screen. The voice is off by default; turning it on and pressing Save
// downloads the model once (the consent), turning it off deletes it. Edits
// only change the draft. Demo mode needs no setup, Kiro CLI or download.
import type { Settings } from "../shared/settings";
import { Codicon } from "./Codicon";
import { headingStyle, linkButtonStyle, mutedStyle, optionStyle } from "./styles";
import { postToHost } from "./vscode-api";
/** Consent text: what is downloaded, from where, under which licence, and what turning it off does. */
export const NEURAL_TEXT =
  "Saving with this on downloads a 90 MB voice model once from huggingface.co (Kokoro-82M, Apache-2.0); after that it runs offline on this machine. English shorts only: other languages keep the system voice. Turning it off deletes the model.";
export const DEMO_TEXT = "Demo mode plays bundled shorts with a pre-generated neural voice. It needs no Kiro CLI, no credits and no download.";
export interface SetupNeuralProps {
  draft: Settings;
  onDraft: (draft: Settings) => void;
}
export function SetupNeural({ draft, onDraft }: SetupNeuralProps) {
  return (
    <fieldset style={{ border: "none", margin: "12px 0 0", padding: 0 }}>
      <legend style={headingStyle}>
        <Codicon name="unmute" />
        Neural voice
      </legend>
      <label style={optionStyle}>
        <input
          type="checkbox"
          aria-label="Neural English voice"
          checked={draft.neuralVoice}
          onChange={(event) => onDraft({ ...draft, neuralVoice: event.currentTarget.checked })}
        />
        <span>Neural English voice (~90 MB)</span>
      </label>
      <p style={{ ...mutedStyle, margin: "2px 0" }} data-testid="neural-consent">
        {NEURAL_TEXT}
      </p>
      <button type="button" style={linkButtonStyle} onClick={() => postToHost({ type: "demo", on: true })}>
        Try demo mode
      </button>
      <p style={{ ...mutedStyle, margin: "2px 0" }}>{DEMO_TEXT}</p>
    </fieldset>
  );
}
