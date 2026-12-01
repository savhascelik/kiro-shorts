// Static showcase build: `pnpm --filter @kiro-shorts/web-studio build:showcase`
// writes apps/web-studio/dist/showcase/ (index.html, assets/, demo-pack/):
// plain files with relative URLs that any static host or `vite preview` serves.
import { fileURLToPath } from "node:url";
import { defineConfig, defaultClientConditions } from "vite";
import react from "@vitejs/plugin-react";
import { demoPackPlugin } from "./build/demo-pack-plugin";

export default defineConfig({
  root: fileURLToPath(new URL("./showcase-site", import.meta.url)),
  base: "./",
  plugins: [react(), demoPackPlugin()],
  resolve: {
    // Workspace packages resolve to their TypeScript source, like the studio.
    conditions: ["source", ...defaultClientConditions],
  },
  server: { fs: { allow: [fileURLToPath(new URL("../..", import.meta.url))] } },
  build: {
    outDir: "../dist/showcase",
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
  },
});
