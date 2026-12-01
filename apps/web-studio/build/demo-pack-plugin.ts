/**
 * Vite plugin of the static showcase: serves `showcase/demo-pack/` at
 * `/demo-pack/` in the dev server, and copies it next to the built page
 * (`dist/showcase/demo-pack/`), so the output is one folder of static files.
 */
import { cpSync, existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

export const PACK_DIR = fileURLToPath(new URL("../../../showcase/demo-pack", import.meta.url));
const MIME: Readonly<Record<string, string>> = { ".json": "application/json", ".wav": "audio/wav" };

export function demoPackPlugin(packDir: string = PACK_DIR): Plugin {
  let outDir = "";
  return {
    name: "kiro-shorts:demo-pack",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use("/demo-pack", (request, response, next) => {
        const relative = normalize(decodeURIComponent((request.url ?? "/").split("?")[0] ?? "/")).replace(/^[\\/]+/, "");
        const file = join(packDir, relative);
        if (relative.startsWith("..") || !file.startsWith(packDir) || !existsSync(file) || !statSync(file).isFile()) {
          next();
          return;
        }
        response.setHeader("content-type", MIME[extname(file)] ?? "application/octet-stream");
        response.end(readFileSync(file));
      });
    },
    closeBundle() {
      if (outDir === "") return;
      if (!existsSync(join(packDir, "manifest.json"))) throw new Error(`demo pack not found at ${packDir}`);
      cpSync(packDir, join(outDir, "demo-pack"), { recursive: true });
    },
  };
}
