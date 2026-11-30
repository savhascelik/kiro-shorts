// Hook recorder bundle: one self-contained ES module that Kiro hooks run with
// `node recorder.mjs <trigger>`. Only Node built-ins stay external.
import { defineConfig } from "vite";

const CONDITIONS = ["source", "node", "import", "default"];

export default defineConfig({
  resolve: { conditions: CONDITIONS },
  ssr: { noExternal: true, target: "node", resolve: { conditions: CONDITIONS } },
  build: {
    ssr: "src/recorder/recorder.ts",
    outDir: "dist/recorder",
    emptyOutDir: true,
    target: "node20",
    minify: false,
    rolldownOptions: {
      output: { format: "es", entryFileNames: "recorder.mjs" },
    },
  },
});
