// Estimates what each extension-host option would add to a .vsix: the raw
// and deflated size (the .vsix is a zip) of the runtime files it must ship.
// Run: node payload-size.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { deflateRawSync } from "node:zlib";

const store = join(import.meta.dirname, "node_modules", ".pnpm");
const pkg = (slot, name) => join(store, slot, "node_modules", name);
const headtts = pkg("@met4citizen+headtts@1.4.0", "@met4citizen/headtts");
const ortWeb = pkg("onnxruntime-web@1.31.1", "onnxruntime-web");
const ortNode = pkg("onnxruntime-node@1.30.0", "onnxruntime-node");
const transformers = pkg("@huggingface+transformers@4.3.2", "@huggingface/transformers");
const sharpWin = pkg("@img+sharp-win32-x64@0.35.6", "@img/sharp-win32-x64");

const headttsFiles = ["modules/worker-tts.mjs", "modules/language.mjs", "modules/language-en-us.mjs", "modules/utils.mjs", "dictionaries/en-us.txt"].map((f) => join(headtts, f));
const winBin = join(ortNode, "bin", "napi-v6", "win32", "x64");
const filesIn = (dir) => readdirSync(dir).map((f) => join(dir, f)).filter((f) => statSync(f).isFile());

const options = {
  "ort-web WASM in Node (universal)": [
    ...headttsFiles,
    join(ortWeb, "dist", "ort.node.min.mjs"),
    join(ortWeb, "dist", "ort-wasm-simd-threaded.mjs"),
    join(ortWeb, "dist", "ort-wasm-simd-threaded.wasm"),
  ],
  "transformers.js + onnxruntime-node, win32-x64 CPU only": [
    ...headttsFiles,
    join(transformers, "dist", "transformers.node.mjs"),
    join(winBin, "onnxruntime.dll"),
    join(winBin, "onnxruntime_binding.node"),
  ],
  "same, plus DirectML (win32-x64 GPU)": [...headttsFiles, join(transformers, "dist", "transformers.node.mjs"), ...filesIn(winBin)],
  "sharp win32-x64 (pulled in by transformers.js unless stubbed)": filesIn(join(sharpWin, "lib")),
  "onnxruntime-node bin, all platforms": [],
};

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}
options["onnxruntime-node bin, all platforms"] = walk(join(ortNode, "bin"));

for (const [name, files] of Object.entries(options)) {
  let raw = 0;
  let zipped = 0;
  for (const f of files) {
    const data = readFileSync(f);
    raw += data.length;
    zipped += deflateRawSync(data, { level: 9 }).length;
  }
  console.log(`${name.padEnd(62)} raw ${(raw / 1048576).toFixed(1).padStart(6)} MB  zipped ${(zipped / 1048576).toFixed(1).padStart(6)} MB`);
}
