// packages/reel-player/vitest.config.ts
import { defineConfig } from "vitest/config";
import { defaultClientConditions } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  resolve: {
    // Resolve workspace packages (core-parser) to their TypeScript source.
    conditions: ["source", ...defaultClientConditions],
  },
  test: {
    environment: "jsdom", // backed by the exact-pinned jsdom@29.1.1 devDependency
    include: ["test/**/*.test.{ts,tsx}"],
    // jsdom stubs for ResizeObserver and matchMedia.
    setupFiles: ["test/setup.ts"],
  },
});
