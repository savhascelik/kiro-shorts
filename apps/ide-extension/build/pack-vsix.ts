// Packaging CLI, run as `node dist/build/pack-vsix.js` from the app directory
// (pnpm runs package scripts there). Stages the bundles, media/, README, LICENSE,
// THIRD_PARTY_NOTICES.md and the shipping manifest in dist/vsix-stage, then writes the .vsix into the
// repository's dist/ide-extension/ folder with @vscode/vsce.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createVSIX } from "@vscode/vsce";
import { EXTENSION_NAME, toShippingManifest, type Manifest } from "./shipping-manifest.js";
import { stageDemoPack, stageTts } from "./stage-extras.js";

const REQUIRED_OUTPUTS = [
  "dist/host/extension.cjs",
  "dist/recorder/recorder.mjs",
  "dist/webview/webview.js",
  "dist/webview/codicon.css",
  "media/kiro-shorts.svg",
];
const BUNDLE_DIRS = ["host", "recorder", "webview"];

async function main(): Promise<number> {
  const appDir = process.cwd();
  const repoRoot = resolve(appDir, "..", "..");
  const missing = REQUIRED_OUTPUTS.filter((file) => !existsSync(join(appDir, file)));
  if (missing.length > 0) {
    process.stderr.write(`Missing build output: ${missing.join(", ")}. Run pnpm build first.\n`);
    return 1;
  }

  const stage = join(appDir, "dist", "vsix-stage");
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(join(stage, "dist"), { recursive: true });
  for (const dir of BUNDLE_DIRS) {
    cpSync(join(appDir, "dist", dir), join(stage, "dist", dir), { recursive: true });
  }
  cpSync(join(appDir, "media"), join(stage, "media"), { recursive: true });
  cpSync(join(appDir, "README.md"), join(stage, "README.md"));
  cpSync(join(repoRoot, "LICENSE"), join(stage, "LICENSE"));
  cpSync(join(appDir, "THIRD_PARTY_NOTICES.md"), join(stage, "THIRD_PARTY_NOTICES.md"));
  stageTts(repoRoot, stage);
  process.stdout.write(stageDemoPack(repoRoot, stage) ? "Demo pack included.\n" : "No demo pack found: Demo mode will say so.\n");

  const workspaceManifest = JSON.parse(readFileSync(join(appDir, "package.json"), "utf8")) as Manifest;
  const shipped = toShippingManifest(workspaceManifest);
  writeFileSync(join(stage, "package.json"), `${JSON.stringify(shipped, null, 2)}\n`);

  const outDir = join(repoRoot, "dist", "ide-extension");
  mkdirSync(outDir, { recursive: true });
  const packagePath = join(outDir, `${EXTENSION_NAME}-${String(shipped["version"])}.vsix`);
  await createVSIX({ cwd: stage, packagePath, dependencies: false, allowMissingRepository: true });
  process.stdout.write(`${packagePath}\n`);
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(`Packaging failed: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  },
);
