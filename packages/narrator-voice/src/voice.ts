/**
 * The Kokoro synthesizer. This is the only module that loads `kokoro-js`,
 * and it does so lazily, so `export`, `check`, and every test run without
 * the model. The model (`q8`, about 92 MB) is downloaded from Hugging Face
 * once and cached; synthesis then runs fully on this machine, and no
 * repository content is sent anywhere.
 */
import type { Synthesizer } from "./voice-feed.js";

export const KOKORO_MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";

export async function createKokoroSynthesizer(): Promise<Synthesizer> {
  const { KokoroTTS } = await import("kokoro-js");
  const tts = await KokoroTTS.from_pretrained(KOKORO_MODEL_ID, { dtype: "q8", device: "cpu" });
  const known = new Set(Object.keys(tts.voices));
  return {
    async synthesize(text, voice, speed) {
      if (!known.has(voice)) throw new Error(`unknown Kokoro voice ${voice}`);
      const audio = await tts.generate(text, { voice: voice as keyof typeof tts.voices, speed });
      return { samples: audio.audio, samplingRate: audio.sampling_rate };
    },
  };
}
