// Downloads the timestamped Kokoro model, its tokenizer and the chosen voices
// from Hugging Face into a local folder, pinned to one repository revision,
// and checks the SHA-256 of each ONNX file. This is the step an integration
// would run once, after the user consented on the setup screen.
//
// Run: node download.mjs [--root <dir>] [--dtype fp32,q8] [--voices a,b]
import { createHash } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, renameSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { arg, DEFAULT_MODEL_ROOT, MODEL_ID, MODEL_REVISION, ONNX_FILES, VOICES } from "./config.mjs";

const root = arg("root", DEFAULT_MODEL_ROOT);
const dtypes = arg("dtype", "fp32,q8").split(",");
const voices = arg("voices", VOICES.join(",")).split(",");

const files = [
  "config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  ...dtypes.map((d) => ONNX_FILES[d].path),
  ...voices.map((v) => `voices/${v}.bin`),
];

async function download(path) {
  const target = join(root, MODEL_ID, path);
  // Files are written as `.part` and renamed when complete, so an
  // interrupted download is never mistaken for a cached file.
  if (existsSync(target)) return { path, bytes: statSync(target).size, cached: true };
  mkdirSync(dirname(target), { recursive: true });
  const url = `https://huggingface.co/${MODEL_ID}/resolve/${MODEL_REVISION}/${path}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  const hash = createHash("sha256");
  const body = Readable.fromWeb(response.body);
  body.on("data", (chunk) => hash.update(chunk));
  await pipeline(body, createWriteStream(`${target}.part`));
  const expected = Object.values(ONNX_FILES).find((f) => f.path === path)?.sha256;
  const actual = hash.digest("hex");
  if (expected && expected !== actual) throw new Error(`SHA-256 mismatch for ${path}: ${actual}`);
  renameSync(`${target}.part`, target);
  return { path, bytes: statSync(target).size, cached: false, verified: Boolean(expected) };
}

const started = performance.now();
let total = 0;
for (const path of files) {
  const r = await download(path);
  total += r.bytes;
  const note = r.cached ? "cached" : r.verified ? "downloaded, sha256 ok" : "downloaded";
  console.log(`${(r.bytes / 1048576).toFixed(2).padStart(8)} MB  ${path}  (${note})`);
}
const seconds = ((performance.now() - started) / 1000).toFixed(1);
console.log(`${files.length} files, ${(total / 1048576).toFixed(1)} MB in ${seconds} s -> ${join(root, MODEL_ID)}`);
