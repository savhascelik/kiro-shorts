// Narration voice for the reel. Only voices that run on this machine
// (`localService`) are used, picked by the text's language: an exact match
// first, then the same primary language, else none (no speech at all).
/** The fields of a SpeechSynthesisVoice that the pick reads. */
export interface VoiceLike {
  name: string;
  lang: string;
  localService: boolean;
}
/** "en_GB" and "EN-gb" both read as "en-gb". */
function normalizeLang(lang: string): string {
  return lang.replace(/_/g, "-").toLowerCase();
}
function primary(lang: string): string {
  return normalizeLang(lang).split("-")[0] ?? "";
}
/**
 * The local voice for `lang`: exact language match (case-insensitive, `_`
 * read as `-`), else the first local voice of the same primary language,
 * else null.
 */
export function pickVoice<V extends VoiceLike>(voices: readonly V[], lang = "en-US"): V | null {
  const local = voices.filter((voice) => voice.localService === true);
  const wanted = normalizeLang(lang);
  const exact = local.find((voice) => normalizeLang(voice.lang) === wanted);
  if (exact !== undefined) return exact;
  return local.find((voice) => primary(voice.lang) === primary(wanted)) ?? null;
}
/** The browser speech engine, or null where the webview has none. */
export function speechEngine(): SpeechSynthesis | null {
  return typeof speechSynthesis === "undefined" ? null : speechSynthesis;
}
/** Every voice the engine lists right now (the list may fill in later). */
export function listVoices(): SpeechSynthesisVoice[] {
  return speechEngine()?.getVoices() ?? [];
}
/** Cancels any speech, then reads `text` with `voice` in the voice's language. */
export function speak(text: string, voice: SpeechSynthesisVoice): void {
  const engine = speechEngine();
  if (engine === null || typeof SpeechSynthesisUtterance === "undefined") return;
  engine.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  engine.speak(utterance);
}
export function stopSpeaking(): void {
  speechEngine()?.cancel();
}
