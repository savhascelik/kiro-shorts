// Webview bundle: a browser app loaded by the Kiro Shorts panel. The host
// builds the HTML itself, so the entry is the TSX module and the output is a
// fixed `webview.js` plus lazy chunks (Shiki themes and grammars).
import { defaultClientConditions, defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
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
