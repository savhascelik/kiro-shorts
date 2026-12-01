// What the opt-in neural English voice downloads: one pinned revision of the
// timestamped Kokoro-82M ONNX export (Apache-2.0), the q8 model, its tokenizer
// and the three persona voices, each with its SHA-256. This is the only place
// that names the download host; `model-download.ts` is the only code that
// reaches it, and only after the user pressed Save with the option on.
import type { Persona } from "@kiro-shorts/core-parser";
export const MODEL_REPO = "onnx-community/Kokoro-82M-v1.0-ONNX-timestamped";
/** Hugging Face commit of the repository (2025-02-21); the files never change under it. */
export const MODEL_REVISION = "dd4401a9add81ac692d20e240d22ec9dda82cc29";
/** Every file URL starts with this prefix. */
export const MODEL_URL_PREFIX = `https://huggingface.co/${MODEL_REPO}/resolve/${MODEL_REVISION}/`;
export interface ModelFile {
  /** Path in the repository and in the local model folder. */
  path: string;
  bytes: number;
  sha256: string;
}
export const MODEL_FILES: readonly ModelFile[] = [
  { path: "onnx/model_quantized.onnx", bytes: 92361055, sha256: "c0c02b3299fd97c34ea92a98e6d41eaa1a739c8f77bf685aac34bd7b34c1132c" },
  { path: "tokenizer.json", bytes: 3497, sha256: "77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34" },
  { path: "voices/bm_george.bin", bytes: 522240, sha256: "c4b235a4c1f2cd3b939fed08b899ce9385638b763f7b73a59616c4fc9bd6c9bc" },
  { path: "voices/am_puck.bin", bytes: 522240, sha256: "fcf73c989033e9233e0b98713eca600c8c74dcc1614b37009d5450ff4a2274a0" },
  { path: "voices/af_nicole.bin", bytes: 522240, sha256: "cd2191ab31b914ed7b318416b0e4440fdf392ddad9106a060819aa600a64f59a" },
];
/** Total download size in bytes (about 90 MiB). */
export const MODEL_BYTES = MODEL_FILES.reduce((sum, file) => sum + file.bytes, 0);
export interface PersonaVoice {
  voice: string;
  speed: number;
}
/** Voices and speeds picked by listening (docs/ide-extension-neural-voice.md). */
export const PERSONA_VOICES: Readonly<Record<Persona, PersonaVoice>> = Object.freeze({
  "crypt-keeper": { voice: "bm_george", speed: 0.9 },
  "mad-scientist": { voice: "am_puck", speed: 1.1 },
  ghost: { voice: "af_nicole", speed: 0.92 },
});
/** Folder of the model inside the extension's global storage. */
export const MODEL_DIR_NAME = "tts";
