// Stages the two optional payloads of the .vsix next to the bundles:
//   tts/        the neural voice runner (packages/tts-runner) with the only files of
//               HeadTTS and onnxruntime-web that it needs, in `tts/lib/` (not a
//               node_modules folder, which vsce would leave out). Universal: no native binary.
//   demo-pack/  the bundled demo shorts (showcase/demo-pack/), copied when the folder exists.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
/** Files of HeadTTS the runner loads (relative to the package folder). */
export const HEADTTS_FILES = [
  "modules/worker-tts.mjs",
  "modules/language.mjs",
  "modules/language-en-us.mjs",
  "modules/utils.mjs",
  "dictionaries/en-us.txt",
  "LICENSE",
] as const;
/** Files of onnxruntime-web's dist/ the WebAssembly backend loads in Node. */
export const ORT_FILES = ["ort.node.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"] as const;
/** The bare import of onnxruntime-web's Node build, and where the staged copy of onnxruntime-common is imported from. */
export const COMMON_SPECIFIER = "onnxruntime-common";
export const COMMON_STAGED = "../ort-common/index.js";
export const RUNNER_FILES = ["runner.mjs", "ort-web-shim.mjs"] as const;
/** Copies the runner into `<stage>/tts`; throws when a file is missing (run pnpm install first). */
export function stageTts(repoRoot: string, stage: string): void {
  const pkg = join(repoRoot, "packages", "tts-runner");
  const headtts = realpathSync(join(pkg, "node_modules", "@met4citizen", "headtts"));
  const ortPackage = realpathSync(join(pkg, "node_modules", "onnxruntime-web"));
  const ort = join(ortPackage, "dist");
  const out = join(stage, "tts");
  const copy = (from: string, to: string): void => {
    if (!existsSync(from)) throw new Error(`Missing file for the neural voice runner: ${from}`);
    mkdirSync(join(to, ".."), { recursive: true });
    cpSync(from, to);
  };
  for (const file of RUNNER_FILES) copy(join(pkg, "src", file), join(out, file));
  for (const file of HEADTTS_FILES) copy(join(headtts, file), join(out, "lib", "headtts", file));
  for (const file of ORT_FILES) copy(join(ort, file), join(out, "lib", "ort", file));
  stageOrtCommon(join(ortPackage, "..", "onnxruntime-common"), out);
}

/**
 * onnxruntime-web's Node build imports `onnxruntime-common` by name, and a
 * node_modules folder would not survive packaging, so its ES module files are
 * staged next to it and the import is rewritten to that relative path.
 */
function stageOrtCommon(common: string, out: string): void {
  const esm = join(realpathSync(common), "dist", "esm");
  const target = join(out, "lib", "ort-common");
  mkdirSync(target, { recursive: true });
  for (const name of readdirSync(esm).filter((file) => file.endsWith(".js"))) cpSync(join(esm, name), join(target, name));
  writeFileSync(join(target, "package.json"), '{ "type": "module" }\n');
  const entry = join(out, "lib", "ort", "ort.node.min.mjs");
  const text = readFileSync(entry, "utf8");
  const bare = `from"${COMMON_SPECIFIER}"`;
  if (!text.includes(bare)) throw new Error(`ort.node.min.mjs no longer imports ${COMMON_SPECIFIER} (expected ${bare}).`);
  writeFileSync(entry, text.split(bare).join(`from"${COMMON_STAGED}"`));
}

/** Copies `showcase/demo-pack/` into `<stage>/demo-pack`; false when the pack does not exist. */
export function stageDemoPack(repoRoot: string, stage: string): boolean {
  const pack = join(repoRoot, "showcase", "demo-pack");
  if (!existsSync(join(pack, "manifest.json"))) return false;
  cpSync(pack, join(stage, "demo-pack"), { recursive: true });
  return true;
}
