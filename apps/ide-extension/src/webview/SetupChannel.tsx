// The channel location of the setup screen: the channel page opens as a tab
// of the active editor group (default) or beside the active editor. Edits
// only change the draft; Save writes the setting.
import { CHANNEL_LOCATIONS, type ChannelLocation, type Settings } from "../shared/settings";
import { Codicon } from "./Codicon";
import { headingStyle, mutedStyle, optionStyle, selectStyle } from "./styles";
export const CHANNEL_LOCATION_LABELS: Readonly<Record<ChannelLocation, string>> = Object.freeze({
  editor: "As an editor tab",
  beside: "Beside the active editor",
});
export const CHANNEL_TEXT = "An open channel page is shown where it is; the choice applies the next time it opens.";
export interface SetupChannelProps {
  draft: Settings;
  onDraft: (draft: Settings) => void;
}
export function SetupChannel({ draft, onDraft }: SetupChannelProps) {
  const pick = (value: string): void => {
    const channel = CHANNEL_LOCATIONS.find((location) => location === value);
    if (channel !== undefined) onDraft({ ...draft, channel });
  };
  return (
    <fieldset style={{ border: "none", margin: "12px 0 0", padding: 0 }}>
      <legend style={headingStyle}>
        <Codicon name="play-circle" />
        Channel
      </legend>
      <label style={optionStyle}>
        <span>Channel page opens</span>
        <select aria-label="Channel page opens" style={selectStyle} value={draft.channel} onChange={(event) => pick(event.currentTarget.value)}>
          {CHANNEL_LOCATIONS.map((location) => (
            <option key={location} value={location}>
              {CHANNEL_LOCATION_LABELS[location]}
            </option>
          ))}
        </select>
      </label>
      <p style={{ ...mutedStyle, margin: "2px 0" }}>{CHANNEL_TEXT}</p>
    </fieldset>
  );
}
