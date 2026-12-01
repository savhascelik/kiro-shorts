// apps/web-studio/src/test-setup.test.ts
// Confirms the Vitest setup file installed its jsdom stubs (Requirement 13.4).
import { describe, expect, it, vi } from "vitest";

describe("test setup stubs", () => {
  it("matchMedia reports matches: false", () => {
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    expect(mql.matches).toBe(false);
    expect(mql.media).toBe("(prefers-reduced-motion: reduce)");
  });

  it("scrollIntoView is a vi.fn spy", () => {
    const el = document.createElement("div");
    el.scrollIntoView();
    expect(vi.isMockFunction(Element.prototype.scrollIntoView)).toBe(true);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it("ResizeObserver is a no-op class", () => {
    const observer = new ResizeObserver(() => undefined);
    expect(() => {
      observer.observe(document.body);
      observer.unobserve(document.body);
      observer.disconnect();
    }).not.toThrow();
  });

  it("global fetch throws on any request", () => {
    expect(() => fetch("https://example.invalid/")).toThrow(
      "unexpected network request",
    );
  });
});
