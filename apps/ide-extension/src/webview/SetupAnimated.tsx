// The "Animated shorts" choice of the setup screen: the narrator also directs
// the scenes of each AI short. Hidden for the template narrator, which never
// calls a model. Edits only change the draft; Save is the consent.
import { LM_MODEL_PREFIX, TEMPLATE_MODEL, type Settings } from "../shared/settings";
import { mutedStyle, optionStyle } from "./styles";
/** Consent text for Kiro backends (Kiro CLI). */
export const ANIMATED_TEXT =
  "Directed scenes make each AI reply longer, so a short uses more Kiro credits. If the scenes come back unusable, Kiro Shorts asks once more for corrected scenes, so a story can take two calls. When off, shorts use built-in scenes.";
/** Consent text for an IDE model (`lm:`). */
export const ANIMATED_LM_TEXT =
  "Directed scenes make each reply of the IDE model longer. If the scenes come back unusable, Kiro Shorts asks the model once more, so a story can take two requests. When off, shorts use built-in scenes.";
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
        {draft.model.startsWith(LM_MODEL_PREFIX) ? ANIMATED_LM_TEXT : ANIMATED_TEXT}
      </p>
    </>
  );
}
