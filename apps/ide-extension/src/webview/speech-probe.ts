// Probes the webview's Web Speech API for voices that run on this machine
// (`localService === true`), the ones that need no network.
import type { SpeechProbeResult } from "../shared/messages";
export const VOICES_WAIT_MS = 3000;
export const MAX_VOICE_NAMES = 10;
export const TEST_SENTENCE = "Kiro Shorts can speak with a local voice inside the IDE.";
function synthesis(): SpeechSynthesis | null {
  return typeof speechSynthesis === "undefined" ? null : speechSynthesis;
}
/** The voice list, waiting up to `waitMs` for `voiceschanged` when it starts empty. */
function loadVoices(synth: SpeechSynthesis, waitMs: number): Promise<SpeechSynthesisVoice[]> {
  const voices = synth.getVoices();
  if (voices.length > 0) return Promise.resolve(voices);
  return new Promise((resolve) => {
    const finish = (): void => {
      clearTimeout(timer);
      synth.removeEventListener("voiceschanged", finish);
      resolve(synth.getVoices());
    };
    const timer = setTimeout(finish, waitMs);
    synth.addEventListener("voiceschanged", finish);
  });
}
/** Counts the available and the local voices. Never rejects. */
export async function runSpeechProbe(waitMs = VOICES_WAIT_MS): Promise<SpeechProbeResult> {
  const synth = synthesis();
  if (synth === null) return { available: false, voiceCount: 0, localVoiceCount: 0, localVoiceNames: [] };
  try {
    const voices = await loadVoices(synth, waitMs);
    const local = voices.filter((voice) => voice.localService);
    return {
      available: true,
      voiceCount: voices.length,
      localVoiceCount: local.length,
      localVoiceNames: local.slice(0, MAX_VOICE_NAMES).map((voice) => voice.name),
    };
  } catch {
    return { available: false, voiceCount: 0, localVoiceCount: 0, localVoiceNames: [] };
  }
}
/** Speaks TEST_SENTENCE with the first local voice; false when there is none. */
export function speakTestSentence(): boolean {
  const synth = synthesis();
  const voice = synth?.getVoices().find((candidate) => candidate.localService);
  if (synth === null || voice === undefined) return false;
  const utterance = new SpeechSynthesisUtterance(TEST_SENTENCE);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  synth.cancel();
  synth.speak(utterance);
  return true;
}
