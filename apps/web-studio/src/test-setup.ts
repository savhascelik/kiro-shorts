// apps/web-studio/src/test-setup.ts
// Vitest setup file (vite.config.ts test.setupFiles). Installs jsdom stubs for
// browser APIs that jsdom lacks, and a global fetch that fails any real network
// request (Requirement 13.4). Tests that fetch pass their own vi.fn fetchImpl.
// Only Vitest loads this file; the Vite production bundle never imports it.
import { vi } from "vitest";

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

// scrollIntoView: a spy, so navigation tests can assert calls.
Element.prototype.scrollIntoView = vi.fn();

// ResizeObserver: a no-op class.
class NoopResizeObserver implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = NoopResizeObserver;

// fetch: any call that reaches the global fetch is an accidental real request.
globalThis.fetch = (): Promise<Response> => {
  throw new Error("unexpected network request");
};
