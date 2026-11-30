// Example tests for the static files shipped by the monorepo foundation.
// Validates: Requirements 1.4, 5.5, 5.6, 5.9, 7.1, 7.2
import { describe, it, expect } from "vitest";
import { exists, readText, splitLines } from "./helpers.ts";

/** Collapse all whitespace runs (including line breaks) to single spaces. */
function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

describe(".gitignore", () => {
  const lines = splitLines(readText(".gitignore")).map((line) => line.trim());

  it.each(["node_modules/", "dist/", "*.tsbuildinfo", ".env*", "!.env.example"])(
    "contains the %s pattern",
    (pattern) => {
      expect(lines).toContain(pattern);
    },
  );

  it("re-includes .env.example after the .env* rule", () => {
    const envRule = lines.indexOf(".env*");
    const negation = lines.indexOf("!.env.example");
    expect(envRule).toBeGreaterThanOrEqual(0);
    expect(negation).toBeGreaterThan(envRule);
  });
});

describe("apps/web-studio entry files", () => {
  it("index.html has a #root mount element", () => {
    const html = readText("apps/web-studio/index.html");
    expect(html).toMatch(/<[a-zA-Z][^>]*\sid=["']root["'][^>]*>/);
  });

  it("index.html loads /src/main.tsx as a module script", () => {
    const html = readText("apps/web-studio/index.html");
    const scripts = html.match(/<script\b[^>]*>/g) ?? [];
    const entry = scripts.find(
      (tag) => /\btype=["']module["']/.test(tag) && /\bsrc=["']\/src\/main\.tsx["']/.test(tag),
    );
    expect(entry).toBeDefined();
  });

  it("main.tsx imports createRoot from react-dom/client and calls it", () => {
    const source = readText("apps/web-studio/src/main.tsx");
    expect(source).toMatch(
      /import\s*\{[^}]*\bcreateRoot\b[^}]*\}\s*from\s*["']react-dom\/client["']/,
    );
    expect(source).toMatch(/\bcreateRoot\s*\(/);
  });

  it("the reels placeholder module exists", () => {
    expect(exists("apps/web-studio/src/reels/placeholder.ts")).toBe(true);
  });
});

describe("LICENSE", () => {
  const text = readText("LICENSE");
  const normalized = normalizeWhitespace(text);

  it.each([
    "MIT License",
    "Permission is hereby granted, free of charge",
    'THE SOFTWARE IS PROVIDED "AS IS"',
    "WITHOUT WARRANTY OF ANY KIND",
  ])("contains the MIT marker %j", (marker) => {
    expect(normalized).toContain(marker);
  });

  it("has the exact copyright line", () => {
    const lines = splitLines(text).map((line) => line.trim());
    expect(lines).toContain("Copyright (c) 2026 kiro-shorts contributors");
  });
});
