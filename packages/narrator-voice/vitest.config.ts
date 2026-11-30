// Resolve workspace packages (core-parser) to their TypeScript source through
// the "source" export condition, so tests never depend on a prior build.
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { conditions: ["source", "import", "default"] },
  ssr: { resolve: { conditions: ["source", "import", "default"] } },
  test: { environment: "node", include: ["test/**/*.test.ts"] },
});
