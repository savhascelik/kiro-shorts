// The "Animated shorts" choice of the setup screen: the narrator also directs
// the scenes of each AI short. Hidden for the template narrator, which never
// calls a model. Edits only change the draft; Save is the consent.
import { TEMPLATE_MODEL, type Settings } from "../shared/settings";
import { mutedStyle, optionStyle } from "./styles";
export const ANIMATED_TEXT =
  "Directed scenes make each AI reply longer, so a short uses more Kiro credits. Still one call per story. When off, shorts use built-in scenes.";
export interface SetupAnimatedProps {
  draft: Settings;
  onDraft: (draft: Settings) => void;
}
export function SetupAnimated({ draft, onDraft }: SetupAnimatedProps) {
  if (draft.model === TEMPLATE_MODEL) return null;
  return (
    <>
      <label style={optionStyle}>
        <input
          type="checkbox"
          aria-label="Animated shorts"
          checked={draft.animated}
          onChange={(event) => onDraft({ ...draft, animated: event.currentTarget.checked })}
        />
        <span>Animated shorts</span>
      </label>
      <p style={{ ...mutedStyle, margin: "2px 0" }} data-testid="animated-consent">
        {ANIMATED_TEXT}
      </p>
    </>
  );
}
