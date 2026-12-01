// A drop-in `transformersModule` for HeadTTS's worker that runs Kokoro on
// onnxruntime-web's WebAssembly backend in Node, without transformers.js,
// onnxruntime-node or sharp: no native binaries at all.
//
// HeadTTS's worker uses only StyleTextToSpeech2Model, AutoTokenizer, Tensor,
// env and LogLevel. Kokoro's tokenizer is one id per IPA character with "$"
// (id 0) at both ends (see tokenizer.json), so it fits in a few lines.
// The model folder holds `onnx/model_quantized.onnx` and `tokenizer.json`.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const root = process.env.KIRO_TTS_MODEL_ROOT;
const ortEntry = process.env.KIRO_TTS_ORT_ENTRY;
if (!root || !ortEntry) throw new Error("KIRO_TTS_MODEL_ROOT and KIRO_TTS_ORT_ENTRY must be set");
const ort = await import(pathToFileURL(ortEntry).href);
ort.env.wasm.numThreads = Number(process.env.KIRO_TTS_THREADS ?? "4");
const MAX_TOKENS = 512;
export const env = { logLevel: 0 };
export const LogLevel = { ERROR: 40 };
export const Tensor = ort.Tensor;
export const StyleTextToSpeech2Model = {
  async from_pretrained() {
    const bytes = readFileSync(join(root, "onnx", "model_quantized.onnx"));
    const session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
    return async (inputs) => {
      const out = await session.run(inputs);
      return { waveform: out.waveform, durations: out.durations };
    };
  },
};
export const AutoTokenizer = {
  async from_pretrained() {
    const { model } = JSON.parse(readFileSync(join(root, "tokenizer.json"), "utf8"));
    const vocab = model.vocab;
    return (text) => {
      const ids = [0];
      for (const c of text) {
        if (c in vocab && ids.length < MAX_TOKENS - 1) ids.push(vocab[c]);
      }
      ids.push(0);
      return { input_ids: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]) };
    };
  },
};
