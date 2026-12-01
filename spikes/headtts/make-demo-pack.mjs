// Generates the neural narration of the demo pack: for every beat of every
// short in showcase/demo-pack/manifest.json, one mono 16-bit PCM WAV (24 kHz,
// the model's native rate) and a `.words.json` with one entry per whitespace
// token of the narration and the time HeadTTS spoke it.
//
// Run: node make-demo-pack.mjs [--pack <dir>] [--dtype q8] [--device ort-web]
// Needs the model first: node download.mjs --dtype q8 --voices bm_george,am_puck,af_nicole
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, PERSONAS } from "./config.mjs";
import { prepare, tokenWordCounts } from "./prepare-text.mjs";
import { startHeadTTS } from "./tts.mjs";

const pack = arg("pack", join(import.meta.dirname, "..", "..", "showcase", "demo-pack"));
const dtype = arg("dtype", "q8");
const device = arg("device", "ort-web");
const RATE = 24000;

function encodeWav(samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => buf.writeInt16LE(s, 44 + i * 2));
  return buf;
}

/** Times of the narration's tokens from HeadTTS's per-word times; null when the word counts differ. */
function alignTokens(narration, result, lengthMs) {
  // A phonetic override followed by punctuation leaves the punctuation as a word of its own.
  const spoken = result.words.map((w, k) => k).filter((k) => /[\p{L}\p{N}]/u.test(result.words[k]));
  const times = spoken.map((k) => {
    const startMs = Math.max(0, Math.round(result.wtimes[k]));
    // HeadTTS 1.4.0 sometimes returns NaN as the duration of the last word.
    const duration = Number.isFinite(result.wdurations[k]) ? result.wdurations[k] : lengthMs - result.wtimes[k];
    return { startMs, endMs: Math.min(Math.round(lengthMs), Math.round(result.wtimes[k] + duration)) };
  });
  const tokens = tokenWordCounts(narration);
  if (tokens.reduce((n, t) => n + t.count, 0) !== times.length) return null;
  let at = 0;
  return tokens.map(({ token, count }) => {
    const first = times[at];
    const last = times[at + count - 1];
    at += count;
    return { word: token, startMs: first.startMs, endMs: Math.max(last.endMs, first.startMs + 1) };
  });
}

const manifest = JSON.parse(readFileSync(join(pack, "manifest.json"), "utf8"));
const tts = startHeadTTS({ dtype, device, voices: Object.values(PERSONAS).map((p) => p.voice) });
await tts.ready;
let totalBytes = 0;
let mismatches = 0;
for (const entry of manifest.shorts) {
  const { storyboard } = JSON.parse(readFileSync(join(pack, entry.file), "utf8"));
  const { voice, speed } = PERSONAS[storyboard.persona];
  const dir = join(pack, "audio", entry.storyId);
  mkdirSync(dir, { recursive: true });
  for (const [index, beat] of storyboard.beats.entries()) {
    const result = await tts.synthesize(prepare(beat.narration), { voice, speed });
    const samples = new Int16Array(result.audio.slice(44));
    const lengthMs = (samples.length / RATE) * 1000;
    let words = alignTokens(beat.narration, result, lengthMs);
    if (words === null) {
      mismatches += 1;
      console.warn(`word count differs: ${entry.storyId}/${index}`);
      const tokens = beat.narration.split(/\s+/).filter(Boolean);
      const total = tokens.reduce((n, t) => n + t.length + 2, 0);
      let acc = 0;
      words = tokens.map((word) => {
        const startMs = Math.round((acc / total) * lengthMs);
        acc += word.length + 2;
        return { word, startMs, endMs: Math.round((acc / total) * lengthMs) };
      });
    }
    const wav = encodeWav(samples);
    totalBytes += wav.length;
    writeFileSync(join(dir, `${index}.wav`), wav);
    writeFileSync(join(dir, `${index}.words.json`), `${JSON.stringify({ v: 1, words }, null, 2)}\n`);
    console.log(`${entry.storyId}/${index}  ${voice} x${speed}  ${(lengthMs / 1000).toFixed(1)} s  ${words.length} words`);
  }
}
await tts.close();
console.log(`total ${(totalBytes / 1048576).toFixed(2)} MB of WAV, ${mismatches} beats aligned by length`);
