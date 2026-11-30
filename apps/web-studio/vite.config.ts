// apps/web-studio/vite.config.ts
import { defineConfig } from "vitest/config";
import { defaultClientConditions } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Resolve workspace packages (e.g. core-parser) to their TypeScript source
    // via the "source" export condition, so dev and tests work before any build.
    conditions: ["source", ...defaultClientConditions],
  },
  test: {
    environment: "jsdom", // backed by the exact-pinned jsdom@29.1.1 devDependency
    include: ["src/**/*.test.{ts,tsx}"],
    // jsdom stubs (matchMedia, scrollIntoView, ResizeObserver) and a fetch
    // that throws on any real network request.
    setupFiles: ["src/test-setup.ts"],
  },
});
