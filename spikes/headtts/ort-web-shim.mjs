// A drop-in `transformersModule` for HeadTTS's worker that runs Kokoro on
// onnxruntime-web's WebAssembly backend in Node, without transformers.js,
// onnxruntime-node or sharp: no native binaries at all.
//
// HeadTTS's worker uses only StyleTextToSpeech2Model, AutoTokenizer, Tensor,
// env and LogLevel. Kokoro's tokenizer is one id per IPA character with "$"
// (id 0) at both ends (see tokenizer.json), so it fits in a few lines.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as ort from "onnxruntime-web";

const root = process.env.HEADTTS_MODEL_ROOT;
if (!root) throw new Error("HEADTTS_MODEL_ROOT is not set");
ort.env.wasm.numThreads = Number(process.env.HEADTTS_WASM_THREADS ?? "1");

const ONNX_BY_DTYPE = { fp32: "model.onnx", q8: "model_quantized.onnx", fp16: "model_fp16.onnx", q4: "model_q4.onnx" };
const MAX_TOKENS = 512;

export const env = { logLevel: 0 };
export const LogLevel = { ERROR: 40 };
export const Tensor = ort.Tensor;

export const StyleTextToSpeech2Model = {
  async from_pretrained(modelId, { dtype = "fp32" } = {}) {
    const bytes = readFileSync(join(root, modelId, "onnx", ONNX_BY_DTYPE[dtype]));
    const session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
    return async (inputs) => {
      const out = await session.run(inputs);
      return { waveform: out.waveform, durations: out.durations };
    };
  },
};

export const AutoTokenizer = {
  async from_pretrained(modelId) {
    const { model } = JSON.parse(readFileSync(join(root, modelId, "tokenizer.json"), "utf8"));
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
