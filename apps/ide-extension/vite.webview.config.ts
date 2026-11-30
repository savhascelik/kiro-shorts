// Webview bundle: a browser app loaded by the Kiro Shorts view. The host
// builds the HTML itself, so the entry is the TSX module and the output is a
// fixed `webview.js` plus lazy chunks (Shiki themes and grammars). The
// codicon font and stylesheet are copied next to it; the host HTML links
// `codicon.css`, whose `url("./codicon.ttf?...")` resolves beside it.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { defaultClientConditions, defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const CODICON_FILES = ["codicon.css", "codicon.ttf"];

function codicons(): Plugin {
  const require = createRequire(import.meta.url);
  return {
    name: "kiro-shorts-codicons",
    apply: "build",
    generateBundle() {
      for (const fileName of CODICON_FILES) {
        const source = readFileSync(require.resolve(`@vscode/codicons/dist/${fileName}`));
        this.emitFile({ type: "asset", fileName, source });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), codicons()],
  base: "./",
  publicDir: false,
  resolve: { conditions: ["source", ...defaultClientConditions] },
  build: {
    outDir: "dist/webview",
    emptyOutDir: true,
    modulePreload: false,
    rolldownOptions: {
      input: "src/webview/main.tsx",
      output: {
        entryFileNames: "webview.js",
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
});
