// Speech for story shorts through the browser's local voices. Only voices
// that run on this machine (`localService`) are used, picked by the text's
// language. `speakLine` reads one narration line sentence by sentence with a
// persona's rate, pitch and pauses, and reports when it starts and ends, so
// the music bed can duck.
/** The fields of a SpeechSynthesisVoice that the pick reads. */
export interface VoiceLike {
  name: string;
  lang: string;
  localService: boolean;
}
/** Rate and pitch of an utterance (Web Speech ranges: rate 0.1..10, pitch 0..2) and the pauses of a line. */
export interface Prosody {
  rate: number;
  pitch: number;
  /** Silence before the first sentence of a line, in ms. */
  leadMs?: number;
  /** Silence between two sentences of a line, in ms. */
  gapMs?: number;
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
/** The sentences of `text`, split after `.`, `!` or `?`. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence !== "");
}
/** The line being spoken (or waiting for its lead or gap); stopping it ends it. */
let active: { stop(): void } | null = null;
/**
 * Cancels any speech, then reads `text` with `voice` and `prosody`: one
 * utterance per sentence, the first after `leadMs` (at once when 0), each
 * next one `gapMs` after the previous ended. `onStart` fires once, `onEnd`
 * once after the last sentence, an error or a stop.
 */
export function speakLine(
  text: string,
  voice: SpeechSynthesisVoice,
  prosody: Prosody,
  handlers: SpeakHandlers = {},
): void {
  const engine = speechEngine();
  if (engine === null || typeof SpeechSynthesisUtterance === "undefined") return;
  stopSpeech();
  const sentences = splitSentences(text);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let started = false;
  let ended = false;
  const end = (): void => {
    if (ended) return;
    ended = true;
    if (timer !== undefined) clearTimeout(timer);
    if (active === line) active = null;
    handlers.onEnd?.();
  };
  const line = { stop: end };
  active = line;
  const speak = (index: number): void => {
    timer = undefined;
    const sentence = sentences[index];
    if (ended || sentence === undefined) return end();
    const utterance = new SpeechSynthesisUtterance(sentence);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = prosody.rate;
    utterance.pitch = prosody.pitch;
    utterance.onstart = () => {
      if (started || ended) return;
      started = true;
      handlers.onStart?.();
    };
    utterance.onend = () => {
      if (ended) return;
      if (index + 1 >= sentences.length) end();
      else timer = setTimeout(() => speak(index + 1), prosody.gapMs ?? 0);
    };
    utterance.onerror = end;
    engine.speak(utterance);
  };
  const lead = prosody.leadMs ?? 0;
  if (lead > 0) timer = setTimeout(() => speak(0), lead);
  else speak(0);
}
/** Stops the current line (its `onEnd` fires) and cancels the engine. */
export function stopSpeech(): void {
  const line = active;
  active = null;
  line?.stop();
  speechEngine()?.cancel();
}
