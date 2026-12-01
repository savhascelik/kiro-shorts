// User settings of the story feed and its narrator, shared by the host and
// the webview. Environment-neutral: no Node or DOM imports. Guards never throw.
/** auto: narrate completed stories; manual: only on "Make short"; off: no shorts. */
export const SHORTS_MODES = ["auto", "manual", "off"] as const;
export type ShortsMode = (typeof SHORTS_MODES)[number];
export const NARRATION_LANGUAGES = ["en", "tr", "es"] as const;
export type NarrationLanguage = (typeof NARRATION_LANGUAGES)[number];
/** Display name of each narration language, in that language. */
export const LANGUAGE_LABELS: Readonly<Record<NarrationLanguage, string>> = Object.freeze({
  en: "English",
  tr: "Türkçe",
  es: "Español",
});
/** editor: the channel page opens as a tab of the active editor group; beside: next to the active editor. */
export const CHANNEL_LOCATIONS = ["editor", "beside"] as const;
export type ChannelLocation = (typeof CHANNEL_LOCATIONS)[number];
/** Model value that lets Kiro CLI pick the model (no `--model` flag). */
export const AUTO_MODEL = "auto";
/** Model value that never calls Kiro CLI: the template narrator writes every short. */
export const TEMPLATE_MODEL = "template";
/** Prefix of a model value that names a language model of the IDE (`vscode.lm`), never passed to Kiro CLI. */
export const LM_MODEL_PREFIX = "lm:";
/** A model id that can never be read as a command-line flag. */
export const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/;
export interface Settings {
  shorts: ShortsMode;
  /** AUTO_MODEL, TEMPLATE_MODEL, a Kiro CLI model id or `lm:<IDE model id>`, matching MODEL_ID. */
  model: string;
  language: NarrationLanguage;
  voice: boolean;
  music: boolean;
  effects: boolean;
  /** The narrator also directs the scenes of an AI short (a longer reply, still one call per story). */
  animated: boolean;
  /** Opt-in neural English voice (a one-time model download after Save); off uses the system voices. */
  neuralVoice: boolean;
  /** Where the channel page opens. */
  channel: ChannelLocation;
}
export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  shorts: "auto",
  model: AUTO_MODEL,
  language: "en",
  voice: true,
  music: true,
  effects: true,
  animated: false,
  neuralVoice: false,
  channel: "editor",
});
const SETTING_KEYS = ["shorts", "model", "language", "voice", "music", "effects", "animated", "neuralVoice", "channel"];
type Json = Record<string, unknown>;
function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}
const isModel = (value: unknown): value is string => typeof value === "string" && MODEL_ID.test(value);
/** True when `value` is exactly a valid `Settings`. */
export function isSettings(value: unknown): value is Settings {
  if (!isObject(value)) return false;
  const own = Object.keys(value);
  if (own.length !== SETTING_KEYS.length || !SETTING_KEYS.every((key) => own.includes(key))) return false;
  return (
    isOneOf(SHORTS_MODES, value.shorts) &&
    isModel(value.model) &&
    isOneOf(NARRATION_LANGUAGES, value.language) &&
    typeof value.voice === "boolean" &&
    typeof value.music === "boolean" &&
    typeof value.effects === "boolean" &&
    typeof value.animated === "boolean" &&
    typeof value.neuralVoice === "boolean" &&
    isOneOf(CHANNEL_LOCATIONS, value.channel)
  );
}
/** Settings from raw stored values; each invalid or missing field takes its default. */
export function normalizeSettings(raw: Record<string, unknown>): Settings {
  const flag = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);
  return {
    shorts: isOneOf(SHORTS_MODES, raw.shorts) ? raw.shorts : DEFAULT_SETTINGS.shorts,
    model: isModel(raw.model) ? raw.model : DEFAULT_SETTINGS.model,
    language: isOneOf(NARRATION_LANGUAGES, raw.language) ? raw.language : DEFAULT_SETTINGS.language,
    voice: flag(raw.voice, DEFAULT_SETTINGS.voice),
    music: flag(raw.music, DEFAULT_SETTINGS.music),
    effects: flag(raw.effects, DEFAULT_SETTINGS.effects),
    animated: flag(raw.animated, DEFAULT_SETTINGS.animated),
    neuralVoice: flag(raw.neuralVoice, DEFAULT_SETTINGS.neuralVoice),
    channel: isOneOf(CHANNEL_LOCATIONS, raw.channel) ? raw.channel : DEFAULT_SETTINGS.channel,
  };
}
