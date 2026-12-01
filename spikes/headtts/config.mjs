// Shared constants of the spike: model id, pinned revision, file hashes,
// persona voices and a tiny command-line option reader.
import { join } from "node:path";

export const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX-timestamped";
// Hugging Face commit of the model repository (2025-02-21), pinned so the
// files never change under the spike.
export const MODEL_REVISION = "dd4401a9add81ac692d20e240d22ec9dda82cc29";

// SHA-256 values are the LFS object ids listed by the Hugging Face tree API.
export const ONNX_FILES = {
  fp32: {
    path: "onnx/model.onnx",
    sha256: "651ea8291843a92276a4a003581a215cb07d15e47dde6fcfb1b768f9a1682054",
  },
  q8: {
    path: "onnx/model_quantized.onnx",
    sha256: "c0c02b3299fd97c34ea92a98e6d41eaa1a739c8f77bf685aac34bd7b34c1132c",
  },
};

// Model files live under node_modules so git ignores them and they go away
// with the spike's dependencies.
export const DEFAULT_MODEL_ROOT = join(import.meta.dirname, "node_modules", ".headtts-model");

// Persona voices (the same mapping as .kiro/steering/narrator-personas.md),
// alternates for listening, and the Spanish voice.
export const PERSONAS = {
  "crypt-keeper": { voice: "bm_george", speed: 0.9, alternate: { voice: "am_fenrir", speed: 0.9 } },
  "mad-scientist": { voice: "am_puck", speed: 1.1, alternate: { voice: "am_michael", speed: 1.15 } },
  ghost: { voice: "af_nicole", speed: 0.92, alternate: { voice: "af_heart", speed: 0.85 } },
};
export const SPANISH_VOICE = "ef_dora";
export const VOICES = [
  ...new Set(
    Object.values(PERSONAS).flatMap((p) => [p.voice, p.alternate.voice]).concat(SPANISH_VOICE),
  ),
];

/** Reads `--name value` from the command line. */
export function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}
