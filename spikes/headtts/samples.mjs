// Writes one WAV per persona (2 or 3 narration lines in the style of the
// cached shorts), alternates, and Spanish samples, each with a
// `.words.json` file of the real word timestamps HeadTTS returned.
//
// Run: node samples.mjs --out <dir> [--dtype fp32] [--device cpu|dml|ort-web]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, PERSONAS, SPANISH_VOICE, VOICES } from "./config.mjs";
import { spellNumbers } from "./spell-numbers.mjs";
import { startHeadTTS } from "./tts.mjs";

const out = arg("out", join(import.meta.dirname, "..", "..", "dist", "tts-spike"));
const dtype = arg("dtype", "fp32");
const device = arg("device", "cpu");
const GAP_MS = 450;
const RATE = 24000;

const LINES = {
  "crypt-keeper": [
    "Come closer, there is a cursed little tale. A Kiro workflow took 13 steps for this job.",
    "Step by step, 13 workflow steps reshaped 186 files. The heart of it beats in the extension file.",
    "The tally: 8693 lines came, 981 went. 4 test runs failed. The crypt is quiet, for now.",
  ],
  "mad-scientist": [
    "The machines hummed and the plan took shape. A Kiro workflow took 17 steps for this job.",
    "Across 17 workflow steps, Kiro touched 192 files. Look closely at the extension file!",
    "8953 new lines, 4546 removed. Another creature walks off the table. It lives!",
  ],
  ghost: [
    "A merge was left half done, and there were changes nobody owned. You had not made them.",
    "One hundred eighty-six files settled into place. The worktree is quiet now. Rest in peace, merge.",
    "The merge is in the past now. The only ghost here is me.",
  ],
};

// HeadTTS has no Spanish G2P module. The first Spanish sample feeds
// hand-written IPA through HeadTTS's `phonetic` input item (what a Spanish
// G2P would produce); the second shows plain Spanish text through the
// English G2P, which is what HeadTTS does today.
const SPANISH_TEXT = [
  "Ciento ochenta y seis archivos encontraron su lugar.",
  "El worktree ya está en silencio. Descansa en paz, merge.",
];
const SPANISH_IPA = [
  "θjˈento oʧˈenta i sˈejs aɾʧˈiβos enkontɾˈaɾon su luɣˈaɾ.",
  "el wˈoɾktɾi ja estˈa en silˈenθjo. deskˈansa en pˈaθ, mˈeɾʧ.",
];

// Text preparation an integration would do before HeadTTS: spell numbers
// (see spell-numbers.mjs) and fix "Kiro", which the rule-based fallback
// reads as "kai-ro" (kIɹO), with a phonetic item for "kee-roh" (kˈiɹO).
function prepare(line) {
  return spellNumbers(line)
    .split(/\b(Kiro)\b/)
    .filter(Boolean)
    .map((part) => (part === "Kiro" ? { type: "phonetic", value: "kˈiɹO", subtitles: "Kiro" } : part));
}

const tts = startHeadTTS({ dtype, device, voices: VOICES });
await tts.ready;
mkdirSync(out, { recursive: true });

async function render(name, inputs, voice, speed, texts) {
  const pcm = [];
  const words = [];
  let offsetMs = 0;
  let patchedEnds = 0;
  const started = performance.now();
  for (let i = 0; i < inputs.length; i++) {
    const r = await tts.synthesize(inputs[i], { voice, speed });
    const samples = new Int16Array(r.audio.slice(44));
    const lineMs = (samples.length / RATE) * 1000;
    r.words.forEach((w, k) => {
      // HeadTTS 1.4.0 sometimes returns NaN as the duration of a line's last
      // word; the line's own audio end is the fallback.
      const ok = Number.isFinite(r.wdurations[k]);
      if (!ok) patchedEnds++;
      const duration = ok ? r.wdurations[k] : lineMs - r.wtimes[k];
      const startMs = Math.max(0, Math.round(offsetMs + r.wtimes[k]));
      words.push({ line: i, text: w.trim(), startMs, endMs: Math.round(offsetMs + r.wtimes[k] + duration) });
    });
    pcm.push(samples, new Int16Array(Math.round((GAP_MS / 1000) * RATE)));
    offsetMs += (samples.length / RATE) * 1000 + GAP_MS;
  }
  const wav = encodeWav(pcm);
  const file = join(out, `${name}.wav`);
  writeFileSync(file, wav);
  writeFileSync(
    join(out, `${name}.words.json`),
    `${JSON.stringify({ voice, speed, dtype, device, lines: texts, words }, null, 2)}\n`,
  );
  const secs = (performance.now() - started) / 1000;
  console.log(
    `${file}  voice=${voice} speed=${speed}  audio=${(offsetMs / 1000).toFixed(1)} s  synth=${secs.toFixed(1)} s  words=${words.length} patchedEnds=${patchedEnds}`,
  );
}

function encodeWav(chunks) {
  const length = chunks.reduce((n, c) => n + c.length, 0);
  const buf = Buffer.alloc(44 + length * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + length * 2, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(length * 2, 40);
  let pos = 44;
  for (const c of chunks) {
    for (const s of c) pos = buf.writeInt16LE(s, pos);
  }
  return buf;
}

for (const [persona, p] of Object.entries(PERSONAS)) {
  await render(`en-${persona}-${p.voice}`, LINES[persona].map(prepare), p.voice, p.speed, LINES[persona]);
}
for (const [persona, p] of Object.entries(PERSONAS)) {
  const a = p.alternate;
  await render(`alt-en-${persona}-${a.voice}`, LINES[persona].map(prepare), a.voice, a.speed, LINES[persona]);
}
// One phonetic item per word, so the word timestamps stay per word.
const ipaItems = SPANISH_IPA.map((line, i) => {
  const shown = SPANISH_TEXT[i].split(" ");
  return line.split(" ").map((value, k) => ({ type: "phonetic", value: `${value} `, subtitles: `${shown[k]} ` }));
});
await render(`es-ghost-${SPANISH_VOICE}-ipa`, ipaItems, SPANISH_VOICE, 0.9, SPANISH_TEXT);
await render(`es-ghost-${SPANISH_VOICE}-english-g2p-unsupported`, SPANISH_TEXT, SPANISH_VOICE, 0.9, SPANISH_TEXT);
await tts.close();
