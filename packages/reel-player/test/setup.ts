// packages/reel-player/test/setup.ts
// Vitest setup file (vitest.config.ts test.setupFiles). Installs jsdom stubs
// for browser APIs that jsdom lacks. Copied from apps/web-studio/src/test-setup.ts.
// Files that opt into the node environment (the source guard) skip them.
if (typeof window !== "undefined") {
  // matchMedia: every query reports matches: false (reduced motion off).
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
  // ResizeObserver: a no-op class.
  class NoopResizeObserver implements ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  globalThis.ResizeObserver = NoopResizeObserver;
}
