// Extension host bundle: one CommonJS file loaded by the VS Code / Kiro IDE
// extension host. `vscode` stays external (the host provides it); everything
// else, including core-parser's TypeScript source, is bundled in.
import { defineConfig } from "vite";

const CONDITIONS = ["source", "node", "import", "default"];

export default defineConfig({
  resolve: { conditions: CONDITIONS },
  ssr: { noExternal: true, target: "node", resolve: { conditions: CONDITIONS } },
  build: {
    ssr: "src/extension.ts",
    outDir: "dist/host",
    emptyOutDir: true,
    target: "node20",
    minify: false,
    rolldownOptions: {
      external: ["vscode"],
      output: { format: "cjs", entryFileNames: "extension.cjs" },
    },
  },
});
