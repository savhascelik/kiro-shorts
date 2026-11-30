// Tests resolve core-parser to its TypeScript source ("source" condition) and
// replace the host-provided `vscode` module with a small fake.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const CONDITIONS = ["source", "import", "default"];

export default defineConfig({
  plugins: [react()],
  resolve: {
    conditions: CONDITIONS,
    alias: { vscode: fileURLToPath(new URL("./test/vscode-stub.ts", import.meta.url)) },
  },
  ssr: { resolve: { conditions: CONDITIONS } },
  test: { environment: "node", include: ["test/**/*.test.{ts,tsx}"] },
});
