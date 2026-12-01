// Measures model load time, synthesis time of one 160-character line and
// peak memory for one dtype/device combination, in a fresh process.
//
// Run: node bench.mjs --dtype fp32 --device cpu [--voice bm_george] [--runs 4]
import { arg } from "./config.mjs";
import { startHeadTTS } from "./tts.mjs";

const dtype = arg("dtype", "fp32");
const device = arg("device", "cpu");
const voice = arg("voice", "bm_george");
const runs = Number(arg("runs", "4"));

// 160 characters, in the style of the cached shorts.
const LINE =
  "One hundred eighty-six files settled into place. The worktree is quiet now. " +
  "Rest in peace, merge. Four test runs failed, and the crypt keeps all of their names.";

const mb = (bytes) => Math.round(bytes / 1048576);
const baseline = process.memoryUsage().rss;
let peak = baseline;
const sampler = setInterval(() => {
  peak = Math.max(peak, process.memoryUsage().rss);
}, 25);

const t0 = performance.now();
const tts = startHeadTTS({ dtype, device, voices: [voice] });
await tts.ready;
const loadMs = performance.now() - t0;
const afterLoad = process.memoryUsage().rss;

const synthMs = [];
let audioMs = 0;
for (let i = 0; i < runs; i++) {
  const t = performance.now();
  const out = await tts.synthesize(LINE, { voice, speed: 1 });
  synthMs.push(performance.now() - t);
  audioMs = ((out.audio.byteLength - 44) / 2 / 24000) * 1000;
}
clearInterval(sampler);
peak = Math.max(peak, process.memoryUsage().rss);
await tts.close();

const warm = synthMs.slice(1).sort((a, b) => a - b);
const median = warm.length ? warm[Math.floor(warm.length / 2)] : synthMs[0];
const result = {
  dtype,
  device,
  voice,
  node: process.version,
  lineChars: LINE.length,
  loadMs: Math.round(loadMs),
  firstSynthMs: Math.round(synthMs[0]),
  warmMedianSynthMs: Math.round(median),
  audioMs: Math.round(audioMs),
  rtfWarm: Number((median / audioMs).toFixed(3)),
  rssBaselineMB: mb(baseline),
  rssAfterLoadMB: mb(afterLoad),
  rssPeakSampledMB: mb(peak),
  maxRssMB: Math.round(process.resourceUsage().maxRSS / 1024),
};
console.log(JSON.stringify(result));
