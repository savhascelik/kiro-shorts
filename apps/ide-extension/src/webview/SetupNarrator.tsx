// Narrator part of the setup screen: when shorts are made, which Kiro CLI or
// IDE model writes them (or the template narrator), the language and the sound.
// Edits only change the draft; nothing is posted from here.
import {
  AUTO_MODEL,
  LANGUAGE_LABELS,
  LM_MODEL_PREFIX,
  NARRATION_LANGUAGES,
  TEMPLATE_MODEL,
  type NarrationLanguage,
  type Settings,
  type ShortsMode,
} from "../shared/settings";
import { usePersonaVoice } from "./audio/use-story-audio";
import type { LmModel, ViewState } from "../shared/view-state";
import { Codicon } from "./Codicon";
import { SetupAnimated } from "./SetupAnimated";
import { headingStyle, mutedStyle, optionStyle, sectionTitleStyle, selectStyle } from "./styles";
export const CREDITS_TEXT = "AI narration uses your Kiro credits once per story (at most twice with animated shorts).";
export const LANGUAGE_TEXT = "Shorts are written and spoken in this language with a voice installed on this machine.";
/** Whether this machine has a local voice for the chosen language. */
export function voiceLine(language: NarrationLanguage, hasVoice: boolean): string {
  const name = LANGUAGE_LABELS[language];
  return hasVoice
    ? `A local ${name} voice is installed.`
    : `No local ${name} voice on this machine. Add one in the system speech settings; until then shorts play with captions only.`;
}
const MODES: { value: ShortsMode; label: string }[] = [
  { value: "auto", label: "Automatic: make a short when a story completes" },
  { value: "manual", label: "Manual: only when I press Make short" },
  { value: "off", label: "Off: do not make shorts" },
];
/** The Kiro CLI line of the setup screen. */
export function cliLine(state: ViewState): string {
  if (state.restricted) return "Kiro CLI is not checked in Restricted Mode; shorts use template narration.";
  const { cli, version } = state.narrator;
  switch (cli) {
    case "unchecked":
    case "checking":
      return "Checking Kiro CLI…";
    case "ready":
      return version === null ? "Kiro CLI is signed in." : `Kiro CLI ${version} is signed in.`;
    case "signed-out":
      return "Kiro CLI is not signed in. Run kiro-cli login in a terminal; shorts use template narration until then.";
    case "missing":
      return "Kiro CLI was not found; shorts use template narration.";
  }
}
export const LM_CONSENT_TEXT =
  "IDE model narration sends the redacted story digest to the model your IDE provides, once per story.";
/** The IDE language model line of the setup screen; null in Restricted Mode. */
export function lmLine(state: ViewState): string | null {
  if (state.restricted) return null;
  const { state: lm, models } = state.narrator.lm;
  switch (lm) {
    case "unchecked":
    case "checking":
      return "Checking language models in this IDE…";
    case "none":
      return "No language models found in this IDE.";
    case "unsupported":
      return "This IDE has no language model API.";
    case "available":
      return models.length === 1
        ? "1 language model in this IDE can narrate."
        : `${models.length} language models in this IDE can narrate.`;
  }
}
/** Model choices: Auto, the CLI's models, the IDE's models, the saved one when it is not listed, then No AI. */
export function modelOptions(
  models: readonly string[],
  saved: string,
  ideModels: readonly LmModel[] = [],
): { value: string; label: string }[] {
  const ide = ideModels.map((model) => ({ value: `${LM_MODEL_PREFIX}${model.id}`, label: `${model.label} (IDE model)` }));
  const listed = models.filter((model) => model !== AUTO_MODEL && model !== TEMPLATE_MODEL && !model.startsWith(LM_MODEL_PREFIX));
  const known = [AUTO_MODEL, TEMPLATE_MODEL, ...listed, ...ide.map((option) => option.value)];
  if (!known.includes(saved)) listed.push(saved);
  return [
    { value: AUTO_MODEL, label: "Auto (Kiro picks)" },
    ...listed.map((model) => ({ value: model, label: model })),
    ...ide,
    { value: TEMPLATE_MODEL, label: "No AI: template narration" },
  ];
}
export interface SetupNarratorProps {
  state: ViewState;
  draft: Settings;
  onDraft: (draft: Settings) => void;
}
const SOUND: { key: "voice" | "music" | "effects"; label: string }[] = [
  { key: "voice", label: "Narration voice" },
  { key: "music", label: "Music" },
  { key: "effects", label: "Sound effects" },
];
export function SetupNarrator({ state, draft, onDraft }: SetupNarratorProps) {
  const set = (patch: Partial<Settings>): void => onDraft({ ...draft, ...patch });
  const hasVoice = usePersonaVoice("mad-scientist", draft.language) !== null;
  const ideModels = state.narrator.lm.state === "available" ? state.narrator.lm.models : [];
  const lm = lmLine(state);
  const pickLanguage = (value: string): void => {
    const language = NARRATION_LANGUAGES.find((code) => code === value);
    if (language !== undefined) set({ language });
  };
  return (
    <fieldset style={{ border: "none", margin: "12px 0 0", padding: 0 }}>
      <legend style={headingStyle}>
        <Codicon name="sparkle" />
        Shorts and narrator
      </legend>
      {MODES.map((mode) => (
        <label key={mode.value} style={optionStyle}>
          <input type="radio" name="shorts-mode" checked={draft.shorts === mode.value} onChange={() => set({ shorts: mode.value })} />
          <span>{mode.label}</span>
        </label>
      ))}
      <div style={sectionTitleStyle}>Narrator</div>
      <label style={optionStyle}>
        <span>Model</span>
        <select aria-label="Narrator model" style={selectStyle} value={draft.model} onChange={(event) => set({ model: event.currentTarget.value })}>
          {modelOptions(state.narrator.models, draft.model, ideModels).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <p style={{ ...mutedStyle, margin: "2px 0" }} data-testid="cli-line">
        {cliLine(state)}
      </p>
      {lm === null ? null : (
        <p style={{ ...mutedStyle, margin: "2px 0" }} data-testid="lm-line">
          {lm}
        </p>
      )}
      {draft.model.startsWith(LM_MODEL_PREFIX) ? (
        <p style={{ ...mutedStyle, margin: "2px 0" }} data-testid="lm-consent">
          {LM_CONSENT_TEXT}
        </p>
      ) : draft.model === TEMPLATE_MODEL ? null : (
        <p style={{ ...mutedStyle, margin: "2px 0" }} data-testid="credits-consent">
          {CREDITS_TEXT}
        </p>
      )}
      <SetupAnimated draft={draft} onDraft={onDraft} />
      <label style={optionStyle}>
        <span>Language</span>
        <select
          aria-label="Narration language"
          style={selectStyle}
          value={draft.language}
          onChange={(event) => pickLanguage(event.currentTarget.value)}
        >
          {NARRATION_LANGUAGES.map((code) => (
            <option key={code} value={code}>
              {LANGUAGE_LABELS[code]}
            </option>
          ))}
        </select>
      </label>
      <p style={{ ...mutedStyle, margin: "2px 0" }}>{LANGUAGE_TEXT}</p>
      <p style={{ ...mutedStyle, margin: "2px 0" }} data-testid="voice-line">
        {voiceLine(draft.language, hasVoice)}
      </p>
      <div style={sectionTitleStyle}>Sound</div>
      {SOUND.map((entry) => (
        <label key={entry.key} style={optionStyle}>
          <input
            type="checkbox"
            checked={draft[entry.key]}
            onChange={(event) => {
              const next = { ...draft };
              next[entry.key] = event.currentTarget.checked;
              onDraft(next);
            }}
          />
          <span>{entry.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
