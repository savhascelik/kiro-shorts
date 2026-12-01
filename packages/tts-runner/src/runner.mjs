// The neural voice runner. The extension host starts it as a Node child
// process (with an IPC channel) and sends one job at a time:
//   host -> runner  { id, type: "synthesize", input, voice, speed, wavPath }
//   runner -> host  { type: "ready" } | { type: "startup-failed", message }
//   runner -> host  { id, type: "done", durationMs, words } | { id, type: "failed", message }
// `input` is a HeadTTS input (a string or a list of text, speech and phonetic
// items). The WAV (mono, 16-bit PCM, 24 kHz) is written to `wavPath`, and
// `words` holds the real word timings in ms. Environment: KIRO_TTS_MODEL_ROOT
// (folder with onnx/, tokenizer.json, voices/), optional KIRO_TTS_THREADS.
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
const SAMPLE_RATE = 24000;
const FRAME_RATE = 40;
const here = import.meta.dirname;
// Packaged: lib/ next to this file. Development: the package's node_modules.
const staged = existsSync(join(here, "lib"));
const headtts = staged ? join(here, "lib", "headtts") : join(here, "..", "node_modules", "@met4citizen", "headtts");
const ortEntry = staged
  ? join(here, "lib", "ort", "ort.node.min.mjs")
  : join(here, "..", "node_modules", "onnxruntime-web", "dist", "ort.node.min.mjs");
const modelRoot = process.env.KIRO_TTS_MODEL_ROOT;
const send = (message) => process.send?.(message);
if (!modelRoot || typeof process.send !== "function") {
  console.error("kiro-shorts tts runner: needs KIRO_TTS_MODEL_ROOT and an IPC channel");
  process.exit(2);
}
process.env.KIRO_TTS_ORT_ENTRY = ortEntry;
const worker = new Worker(pathToFileURL(join(headtts, "modules", "worker-tts.mjs")), { env: { ...process.env } });
const pending = new Map();
let nextRef = 1;
worker.on("error", (error) => {
  send({ type: "startup-failed", message: String(error?.message ?? error) });
  process.exit(1);
});
worker.on("message", (message) => {
  if (message.type === "ready") return send({ type: "ready" });
  const job = pending.get(message.ref);
  if (job === undefined) return;
  pending.delete(message.ref);
  if (message.type === "error") return send({ id: job.id, type: "failed", message: String(message.data?.error) });
  try {
    send({ id: job.id, type: "done", ...finish(message.data, job.wavPath) });
  } catch (error) {
    send({ id: job.id, type: "failed", message: String(error?.message ?? error) });
  }
});
worker.postMessage({
  type: "connect",
  data: {
    transformersModule: pathToFileURL(join(here, "ort-web-shim.mjs")).href,
    model: "kokoro",
    dtype: "q8",
    device: "wasm",
    styleDim: 256,
    frameRate: FRAME_RATE,
    audioSampleRate: SAMPLE_RATE,
    languages: ["en-us"],
    dictionaryPath: join(headtts, "dictionaries") + "/",
    voicePath: join(modelRoot, "voices"),
    voices: [],
    deltaStart: -10,
    deltaEnd: 10,
    trace: 0,
  },
});
/** Writes the WAV atomically and returns the duration and the word timings. */
function finish(data, wavPath) {
  const wav = Buffer.from(data.audio);
  mkdirSync(dirname(wavPath), { recursive: true });
  writeFileSync(`${wavPath}.tmp`, wav);
  renameSync(`${wavPath}.tmp`, wavPath);
  const words = data.words
    .map((word, i) => ({
      word: String(word).trim(),
      startMs: Math.max(0, Math.round(data.wtimes[i])),
      endMs: Math.max(0, Math.round(data.wtimes[i] + data.wdurations[i])),
    }))
    .filter((word) => word.word !== "");
  return { durationMs: Math.round(((wav.length - 44) / 2 / SAMPLE_RATE) * 1000), words };
}
process.on("message", (message) => {
  if (message?.type === "exit") process.exit(0);
  if (message?.type !== "synthesize") return;
  const ref = nextRef++;
  pending.set(ref, { id: message.id, wavPath: message.wavPath });
  worker.postMessage({
    type: "synthesize",
    id: ref,
    data: { input: message.input, voice: message.voice, speed: message.speed, language: "en-us", audioEncoding: "wav" },
  });
});
