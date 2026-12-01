// Static checks over every Source_File under src/ and the manifest: size,
// naming, no network APIs, no analytics/LLM packages, no app-to-app imports.
// Comments are stripped before content checks, so a comment naming a
// forbidden API does not count.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const APP_DIR = fileURLToPath(new URL("..", import.meta.url));
const SRC_DIR = join(APP_DIR, "src");

function listSources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return listSources(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const FILES = listSources(SRC_DIR).map((path) => ({
  key: relative(SRC_DIR, path).split(sep).join("/"),
  text: readFileSync(path, "utf8"),
}));

/** Source text without block and line comments (line count preserved). */
function codeOf(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, " "))
    .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
}

/** Same pattern as apps/web-studio/src/boundaries.test.ts. */
const FORBIDDEN_PACKAGE =
  /analytics|telemetry|track|sentry|posthog|mixpanel|segment|amplitude|datadog|newrelic|bugsnag|rollbar|logrocket|fullstory|hotjar|opentelemetry|openai|anthropic|langchain|llm|gpt|gemini|genai|generative-ai|mistral|cohere|groq|ollama|replicate|huggingface|bedrock|^ai$|^@ai-sdk\//i;

const KEBAB = "[a-z0-9]+(?:-[a-z0-9]+)*";
const KEBAB_TS = new RegExp(`^${KEBAB}\\.ts$`);
const PASCAL_TSX = /^[A-Z][A-Za-z0-9]*\.tsx$/;

function importSpecifiers(code: string): string[] {
  const pattern = /(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g;
  return [...code.matchAll(pattern)].map((match) => match[1] ?? "");
}

describe("ide-extension sources", () => {
  it("finds the sources", () => {
    const keys = FILES.map((file) => file.key);
    expect(keys).toContain("extension.ts");
    expect(keys).toContain("webview/main.tsx");
  });

  it("keeps every Source_File at 250 lines or fewer", () => {
    const tooLong = FILES.map(({ key, text }) => {
      const lines = text.split(/\r?\n/);
      if (lines[lines.length - 1] === "") lines.pop();
      return { key, lines: lines.length };
    }).filter((file) => file.lines > 250);
    expect(tooLong).toEqual([]);
  });

  it("names modules kebab-case .ts and components PascalCase .tsx", () => {
    const badNames = FILES.map((file) => file.key).filter((key) => {
      const name = key.slice(key.lastIndexOf("/") + 1);
      if (name === "main.tsx") return false;
      return name.endsWith(".tsx") ? !PASCAL_TSX.test(name) : !KEBAB_TS.test(name);
    });
    expect(badNames).toEqual([]);
  });

  it("uses no network APIs", () => {
    const network =
      /(?<![\w$])fetch\s*\(|\b(?:XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b|\b(?:https?|net|tls|dgram)\s*\.\s*(?:get|request|connect|createConnection|createSocket)\s*\(|\bfrom\s*["'](?:node:)?(?:https?|net|tls|dgram|http2)["']|\bimport\s*\(\s*["'](?:node:)?(?:https?|net|tls|dgram|http2)["']/;
    expect(FILES.filter((file) => network.test(codeOf(file.text))).map((file) => file.key)).toEqual([]);
  });
  it("reaches the network in exactly one place: the consented neural voice model download from the pinned revision", () => {
    // The single exception to "the extension makes no network calls of its own" (product.md).
    const download = FILES.find((file) => file.key === "host/tts/model-download.ts");
    expect(download).toBeDefined();
    const code = codeOf(download?.text ?? "");
    expect(code).toMatch(/\(options\.fetch \?\? fetch\)\(`\$\{MODEL_URL_PREFIX\}\$\{file\.path\}`/);
    // The consent text on the setup screen names the host, but never builds a URL from it.
    expect(FILES.filter((file) => /huggingface\.co/.test(codeOf(file.text))).map((file) => file.key).sort()).toEqual([
      "host/tts/model-spec.ts",
      "webview/SetupNeural.tsx",
    ]);
    expect(codeOf(FILES.find((file) => file.key === "host/tts/model-spec.ts")?.text ?? "")).toMatch(
      /MODEL_URL_PREFIX = `https:\/\/huggingface\.co\/\$\{MODEL_REPO\}\/resolve\/\$\{MODEL_REVISION\}\/`/,
    );
    // Only the download module may use the global fetch at all.
    const users = FILES.filter((file) => /(?<![\w$.])fetch\b/.test(codeOf(file.text)));
    expect(users.map((file) => file.key)).toEqual(["host/tts/model-download.ts"]);
  });

  it("imports nothing from apps/web-studio", () => {
    const appImports = FILES.flatMap(({ key, text }) =>
      importSpecifiers(codeOf(text))
        .filter((spec) => /web-studio/.test(spec))
        .map((spec) => `${key}: ${spec}`),
    );
    expect(appImports).toEqual([]);
  });

  it("keeps panel chrome to theme variables: no colour literals, gradients, transitions, animations or emoji", () => {
    const chrome = FILES.filter(({ key }) => key.startsWith("webview/") && !key.startsWith("webview/reel/"));
    expect(chrome.map((file) => file.key)).toContain("webview/styles.ts");
    const forbidden: [string, RegExp][] = [
      ["hex colour", /#[0-9a-fA-F]{3,8}\b/],
      ["rgb()", /\brgba?\(/],
      ["hsl()", /\bhsla?\(/],
      ["gradient", /gradient\(/],
      ["transition", /\btransition\s*:/],
      ["animation", /\banimation\s*:/],
      ["emoji", /\p{Extended_Pictographic}/u],
    ];
    const hits = chrome.flatMap(({ key, text }) =>
      forbidden.filter(([, pattern]) => pattern.test(text)).map(([name]) => `${key}: ${name}`),
    );
    expect(hits).toEqual([]);
  });

  it("keeps reel compositions free of time, randomness, timers and locale APIs", () => {
    const reel = FILES.filter(({ key }) => key.startsWith("webview/reel/"));
    expect(reel.map((file) => file.key)).toContain("webview/reel/StoryComposition.tsx");
    // Same pattern as packages/reel-player/test/guards/source-guard.test.ts.
    const impure =
      /\bDate\b|\bperformance\s*\.\s*now\b|\bMath\s*\.\s*random\b|\bcrypto\b|\bsetTimeout\b|\bsetInterval\b|\brequestAnimationFrame\b|\bIntl\b|\btoLocale\w*/;
    expect(reel.filter(({ text }) => impure.test(codeOf(text))).map((file) => file.key)).toEqual([]);
  });
  it("imports and declares no analytics, telemetry, or LLM package", () => {
    const manifest = JSON.parse(readFileSync(join(APP_DIR, "package.json"), "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const declared = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
    expect(declared.filter((name) => FORBIDDEN_PACKAGE.test(name))).toEqual([]);
    expect(declared.filter((name) => /web-studio/.test(name))).toEqual([]);
    const imported = FILES.flatMap(({ text }) => importSpecifiers(codeOf(text))).filter(
      (spec) => !spec.startsWith("."),
    );
    expect(imported.filter((spec) => FORBIDDEN_PACKAGE.test(spec))).toEqual([]);
  });
});
