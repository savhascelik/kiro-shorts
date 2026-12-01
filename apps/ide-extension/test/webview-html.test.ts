import { describe, expect, it } from "vitest";
import { buildCsp, buildWebviewHtml } from "../src/host/webview-html";
const CSP_SOURCE = "vscode-webview://abc123";
const NONCE = "q1Zx+9/abcDEF0123456==";
const SCRIPT = "vscode-webview://abc123/dist/webview/webview.js";
const STYLE = "vscode-webview://abc123/dist/webview/codicon.css";
const INPUT = { cspSource: CSP_SOURCE, nonce: NONCE, scriptUri: SCRIPT, styleUri: STYLE } as const;
const html = buildWebviewHtml({ ...INPUT, surface: "feed" });
function cspOf(document: string): string {
  const match = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(document);
  return match?.[1] ?? "";
}
function directives(csp: string): Map<string, string[]> {
  return new Map(
    csp.split(";").map((part) => {
      const [name = "", ...values] = part.trim().split(/\s+/);
      return [name, values];
    }),
  );
}
describe("buildWebviewHtml", () => {
  const csp = cspOf(html);
  const parsed = directives(csp);
  it("embeds the CSP and starts from default-src 'none'", () => {
    expect(csp).toBe(buildCsp(CSP_SOURCE, NONCE));
    expect(parsed.get("default-src")).toEqual(["'none'"]);
  });
  it("tags the only script with the nonce that script-src allows", () => {
    const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((match) => match[0]);
    expect(scripts).toHaveLength(1);
    expect(scripts[0]).toContain(`nonce="${NONCE}"`);
    expect(scripts[0]).toContain(`src="${SCRIPT}"`);
    expect(scripts[0]).toContain('type="module"');
    expect(parsed.get("script-src")).toEqual([`'nonce-${NONCE}'`, CSP_SOURCE]);
  });
  it("allows no eval, no WebAssembly compilation and no inline scripts", () => {
    expect(csp).not.toMatch(/unsafe-eval|wasm-unsafe-eval/);
    expect(parsed.get("script-src")).not.toContain("'unsafe-inline'");
    expect(parsed.get("style-src")).toEqual([CSP_SOURCE, "'unsafe-inline'"]);
  });
  it("names no origin besides the webview's own resource origin", () => {
    expect(csp).not.toMatch(/https?:/);
    expect(csp).not.toContain("*");
    const sources = [...parsed.values()].flat();
    const allowed = new Set(["'none'", "'unsafe-inline'", `'nonce-${NONCE}'`, CSP_SOURCE, "data:", "blob:"]);
    expect(sources.filter((source) => !allowed.has(source))).toEqual([]);
  });
  it("has the root element with its surface, and the same CSP for the channel page", () => {
    expect(html).toContain('<div id="root" data-surface="feed"></div>');
    const channel = buildWebviewHtml({ ...INPUT, surface: "channel" });
    expect(channel).toContain('<div id="root" data-surface="channel"></div>');
    expect(cspOf(channel)).toBe(csp);
  });
  it("links codicon.css as its one stylesheet, which style-src allows", () => {
    const links = [...html.matchAll(/<link\b[^>]*>/g)].map((match) => match[0]);
    expect(links).toEqual([`<link rel="stylesheet" href="${STYLE}">`]);
    expect(STYLE.startsWith(CSP_SOURCE)).toBe(true);
    expect(parsed.get("font-src")).toEqual([CSP_SOURCE]);
  });
});
