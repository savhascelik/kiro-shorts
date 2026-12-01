// In-process HeadTTS client for Node: runs HeadTTS's own worker module in a
// worker_thread (no HTTP or WebSocket server, no port), the way an extension
// host would hold one model instance for every panel.
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { DEFAULT_MODEL_ROOT, MODEL_ID } from "./config.mjs";

const headttsMain = import.meta.resolve("@met4citizen/headtts");
const workerUrl = new URL("./worker-tts.mjs", headttsMain);
const dictionaryPath = fileURLToPath(new URL("../dictionaries/", headttsMain));

/**
 * Starts the worker and resolves once the model, tokenizer, voices and the
 * en-us dictionary are loaded.
 */
//
// `device`: "cpu" (transformers.js on onnxruntime-node, native), "dml"
// (DirectML, Windows GPU, native), or "ort-web" (ort-web-shim.mjs:
// onnxruntime-web WebAssembly, no native binaries).
export function startHeadTTS({ dtype = "fp32", device = "cpu", voices = [], modelRoot = DEFAULT_MODEL_ROOT } = {}) {
  process.env.HEADTTS_MODEL_ROOT = modelRoot;
  const backend = device === "ort-web" ? "ort-web-shim.mjs" : "transformers-offline.mjs";
  const worker = new Worker(workerUrl, { env: { ...process.env } });
  const pending = new Map();
  let nextId = 1;

  const ready = new Promise((resolve, reject) => {
    worker.on("error", (error) => {
      reject(error);
      for (const p of pending.values()) p.reject(error);
    });
    worker.on("message", (message) => {
      if (message.type === "ready") resolve();
      if (message.type !== "audio" && message.type !== "error") return;
      const p = pending.get(message.ref);
      if (!p) return;
      pending.delete(message.ref);
      if (message.type === "error") p.reject(new Error(message.data.error));
      else p.resolve(message.data);
    });
  });

  worker.postMessage({
    type: "connect",
    data: {
      transformersModule: pathToFileURL(join(import.meta.dirname, backend)).href,
      model: MODEL_ID,
      dtype,
      device: device === "ort-web" ? "wasm" : device,
      styleDim: 256,
      frameRate: 40,
      audioSampleRate: 24000,
      languages: ["en-us"],
      dictionaryPath,
      voicePath: join(modelRoot, MODEL_ID, "voices"),
      voices,
      deltaStart: -10,
      deltaEnd: 10,
      trace: 0,
    },
  });

  /**
   * Synthesizes one line. Resolves with HeadTTS's audio object: `audio`
   * (WAV, 24 kHz mono 16-bit), `words`, `wtimes`, `wdurations` (ms).
   */
  function synthesize(input, { voice, speed = 1, language = "en-us" }) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      worker.postMessage({
        type: "synthesize",
        id,
        data: { input, voice, speed, language, audioEncoding: "wav" },
      });
    });
  }

  return { ready, synthesize, close: () => worker.terminate() };
}
