// Speech for story shorts through the browser's local voices. Only voices
// that run on this machine (`localService`) are used, picked by the text's
// language. `speakLine` reads one narration line with a persona's rate and
// pitch and reports when it starts and ends, so the music bed can duck.
/** The fields of a SpeechSynthesisVoice that the pick reads. */
export interface VoiceLike {
  name: string;
  lang: string;
  localService: boolean;
}
/** Rate and pitch of an utterance (Web Speech ranges: rate 0.1..10, pitch 0..2). */
export interface Prosody {
  rate: number;
  pitch: number;
}
export interface SpeakHandlers {
  onStart?: () => void;
  /** Called once when the line ends, fails or is cancelled. */
  onEnd?: () => void;
}
/** "en_GB" and "EN-gb" both read as "en-gb". */
export function normalizeLang(lang: string): string {
  return lang.replace(/_/g, "-").toLowerCase();
}
export function primaryLang(lang: string): string {
  return normalizeLang(lang).split("-")[0] ?? "";
}
/** Local voices of `lang`'s primary language, exact matches first, list order kept otherwise. */
export function voicesFor<V extends VoiceLike>(voices: readonly V[], lang: string): V[] {
  const wanted = normalizeLang(lang);
  const local = voices.filter((voice) => voice.localService === true && primaryLang(voice.lang) === primaryLang(wanted));
  const exact = local.filter((voice) => normalizeLang(voice.lang) === wanted);
  return [...exact, ...local.filter((voice) => normalizeLang(voice.lang) !== wanted)];
}
/**
 * The local voice for `lang`: exact language match (case-insensitive, `_`
 * read as `-`), else the first local voice of the same primary language,
 * else null.
 */
export function pickVoice<V extends VoiceLike>(voices: readonly V[], lang = "en-US"): V | null {
  return voicesFor(voices, lang)[0] ?? null;
}
/** The browser speech engine, or null where the webview has none. */
export function speechEngine(): SpeechSynthesis | null {
  return typeof speechSynthesis === "undefined" ? null : speechSynthesis;
}
/** Every voice the engine lists right now (the list may fill in later). */
export function listVoices(): SpeechSynthesisVoice[] {
  return speechEngine()?.getVoices() ?? [];
}
/** Cancels any speech, then reads `text` with `voice` and `prosody`. */
export function speakLine(
  text: string,
  voice: SpeechSynthesisVoice,
  prosody: Prosody,
  handlers: SpeakHandlers = {},
): void {
  const engine = speechEngine();
  if (engine === null || typeof SpeechSynthesisUtterance === "undefined") return;
  engine.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = prosody.rate;
  utterance.pitch = prosody.pitch;
  let ended = false;
  const end = (): void => {
    if (ended) return;
    ended = true;
    handlers.onEnd?.();
  };
  utterance.onstart = () => handlers.onStart?.();
  utterance.onend = end;
  utterance.onerror = end;
  engine.speak(utterance);
}
export function stopSpeech(): void {
  speechEngine()?.cancel();
}
