// apps/web-studio/src/boundaries.test.ts
// Static boundary checks over every Studio Source_File and package.json
// (Requirements 1.1, 1.4, 1.5, 11.4, 11.5, 11.6, 11.7, 13.7).
// Content rules scan comment-free code (boundary-scan.ts), so comments that
// name a forbidden API do not count. This file and boundary-scan.ts are test
// code, so the content rules never scan the patterns written here.
import { describe, expect, it } from "vitest";
import packageJsonText from "../package.json?raw";
import selfText from "./boundaries.test.ts?raw";
import { classifySources, codeOf, importSpecifiers, packageName, TEST_FILE } from "./boundary-scan";

const SELF = "./boundaries.test.ts";
// import.meta.glob leaves out the importing file, so this file is added back.
const FILES: Record<string, string> = {
  ...import.meta.glob<string>("./**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }),
  [SELF]: selfText,
};
const KEYS = Object.keys(FILES).sort();
const GRAPH = classifySources(FILES);

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}
const PKG = JSON.parse(packageJsonText) as PackageJson;
const RUNTIME = PKG.dependencies ?? {};
const ALL_DEPS: Record<string, string> = {
  ...PKG.peerDependencies,
  ...PKG.optionalDependencies,
  ...PKG.devDependencies,
  ...RUNTIME,
};

/** Keys of production files whose comment-free code matches `pattern`. */
const productionMatching = (pattern: RegExp, keys = GRAPH.production): string[] =>
  keys.filter((key) => pattern.test(GRAPH.code.get(key) ?? ""));

describe("boundary scanner", () => {
  it("drops comments and template text but keeps code, strings, and lines", () => {
    const sample = [
      'const a = "x"; // fetch(',
      "/* new Date() */ const t = `Date ${Math.random()} fetch(`;",
      'const r = /"/g; const b = 1;',
    ].join("\n");
    const code = codeOf(sample);
    expect(code).not.toMatch(/fetch|Date/);
    expect(code).toContain('"x"');
    expect(code).toContain("${Math.random()}");
    expect(code).toContain('const r = /"/g; const b = 1;');
    expect(code.split("\n")).toHaveLength(3);
  });

  it("lists import specifiers, not other calls", () => {
    const code = 'import a from "x";\nArray.from("no");\nexport * from "./y";\nvoid import("z");';
    expect(importSpecifiers(code)).toEqual(["x", "./y", "z"]);
  });

  it("classifies test helpers as test code and the app modules as production", () => {
    const support = [...GRAPH.testCode].filter((key) => !TEST_FILE.test(key)).sort();
    expect(support).toEqual([
      "./boundary-scan.ts",
      "./test-setup.ts",
      "./ui/FeedViewHarness.tsx",
    ]);
    for (const key of ["./main.tsx", "./App.tsx"]) {
      expect(GRAPH.production).toContain(key);
    }
    const leaks = GRAPH.production.filter((key) =>
      (GRAPH.localImports.get(key) ?? []).some((target) => GRAPH.testCode.has(target)),
    );
    expect(leaks).toEqual([]);
  });
});

describe("Source_File size and naming (Requirement 1.5)", () => {
  const KEBAB = "[a-z0-9]+(?:-[a-z0-9]+)*";
  const KEBAB_TS = new RegExp(`^${KEBAB}(?:\\.${KEBAB})*\\.ts$`);
  const PASCAL_TSX = new RegExp(`^[A-Z][A-Za-z0-9]*(?:\\.${KEBAB})*\\.tsx$`);
  const KEBAB_TEST_TSX = new RegExp(`^(${KEBAB})(?:\\.${KEBAB})*\\.test\\.tsx$`);

  function followsNaming(key: string): boolean {
    if (key === "./vite-env.d.ts" || key === "./main.tsx") return true;
    const dir = key.slice(0, key.lastIndexOf("/") + 1);
    const name = key.slice(dir.length);
    if (name.endsWith(".d.ts") || name === "main.tsx") return false;
    if (!name.endsWith(".tsx")) return KEBAB_TS.test(name);
    if (PASCAL_TSX.test(name)) return true;
    // A JSX test of a kebab-case module keeps that module's name.
    const subject = KEBAB_TEST_TSX.exec(name)?.[1];
    return subject !== undefined && KEYS.includes(`${dir}${subject}.ts`);
  }

  it("finds the Studio sources", () => {
    expect(KEYS).toContain("./main.tsx");
    expect(KEYS).toContain(SELF);
  });

  it("keeps every Source_File at 250 lines or fewer", () => {
    const tooLong = KEYS.map((key) => {
      const lines = (FILES[key] ?? "").split(/\r?\n/);
      if (lines[lines.length - 1] === "") lines.pop();
      return { key, lines: lines.length };
    }).filter((file) => file.lines > 250);
    expect(tooLong).toEqual([]);
  });

  it("names modules kebab-case .ts and components PascalCase .tsx", () => {
    expect(KEYS.filter((key) => !followsNaming(key))).toEqual([]);
  });
});

describe("imports (Requirements 1.4, 11.5, 11.6)", () => {
  const scanned = KEYS.filter((key) => key !== SELF);
  // `virtual:self-feed` is the one Vite virtual module (build/self-feed-plugin.ts), not a package.
  const VIRTUAL_MODULES = new Set(["virtual:self-feed"]);
  const bare = (key: string): string[] =>
    (GRAPH.specifiers.get(key) ?? []).filter(
      (spec) => !spec.startsWith(".") && !VIRTUAL_MODULES.has(spec),
    );
  const FORBIDDEN_PACKAGE =
    /analytics|telemetry|track|sentry|posthog|mixpanel|segment|amplitude|datadog|newrelic|bugsnag|rollbar|logrocket|fullstory|hotjar|opentelemetry|openai|anthropic|langchain|llm|gpt|gemini|genai|generative-ai|mistral|cohere|groq|ollama|replicate|huggingface|bedrock|^ai$|^@ai-sdk\//i;

  it("has zero deep imports into core-parser", () => {
    const deep = scanned.flatMap((key) =>
      (GRAPH.specifiers.get(key) ?? [])
        .filter((spec) => spec.startsWith("@kiro-shorts/core-parser/") || /core-parser\/(?:src|dist)\b/.test(spec))
        .map((spec) => `${key}: ${spec}`),
    );
    expect(deep).toEqual([]);
  });

  it("imports no analytics, telemetry, error-reporting, or LLM SDK", () => {
    const imported = scanned.flatMap((key) => bare(key).map(packageName));
    expect(imported.filter((name) => FORBIDDEN_PACKAGE.test(name))).toEqual([]);
    expect(Object.keys(ALL_DEPS).filter((name) => FORBIDDEN_PACKAGE.test(name))).toEqual([]);
  });

  it("keeps the Node-only voice tool and Kokoro out of every studio source", () => {
    const VOICE_TOOL = /^(?:@kiro-shorts\/narrator-voice|kokoro-js|phonemizer|onnxruntime-(?:node|web)|@huggingface\/)/;
    const imported = scanned.flatMap((key) => bare(key).map((spec) => `${key}: ${spec}`));
    expect(imported.filter((entry) => VOICE_TOOL.test(entry.split(": ")[1] ?? ""))).toEqual([]);
    expect(Object.keys(RUNTIME).filter((name) => VOICE_TOOL.test(name))).toEqual([]);
  });

  it("imports bare packages only from declared dependencies", () => {
    const undeclared = scanned.flatMap((key) => {
      const allowed = GRAPH.testCode.has(key) ? ALL_DEPS : RUNTIME;
      return bare(key)
        .filter((spec) => !Object.hasOwn(allowed, packageName(spec)))
        .map((spec) => `${key}: ${spec}`);
    });
    expect(undeclared).toEqual([]);
  });
});

// Reel determinism (Requirement 7.2) is checked where the reels live:
// packages/reel-player/test/guards/source-guard.test.ts.
describe("network and storage (Requirements 11.4, 11.7)", () => {
  // The static showcase reads its own demo pack files; its loader is the one
  // module that may call fetch, and only with relative URLs (checked below).
  const PACK_LOADER = "./pack-showcase/load-pack.ts";
  it("references fetch nowhere, except the showcase's loader of its own files", () => {
    const fetchUse = /(?<![\w$])fetch\s*\(|\b(?:globalThis|window|self)\s*\.\s*fetch\b/;
    expect(productionMatching(fetchUse, GRAPH.production.filter((key) => key !== PACK_LOADER))).toEqual([]);
    expect(productionMatching(/\b(?:XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/)).toEqual([]);
  });

  it("lets the showcase loader read only relative URLs of its own folder", () => {
    const code = GRAPH.code.get(PACK_LOADER) ?? "";
    expect(code).toContain('PACK_BASE = "./demo-pack/"');
    expect(code).not.toMatch(/https?:|\/\/[a-z]/i);
    expect(productionMatching(/\bPACK_BASE\b/)).toContain(PACK_LOADER);
  });  it("never touches localStorage, sessionStorage, IndexedDB, or cookies", () => {
    const storage = /\b(?:localStorage|sessionStorage|indexedDB)\b|\bdocument\s*\.\s*cookie\b/;
    expect(productionMatching(storage)).toEqual([]);
  });
});

describe("package.json (Requirements 1.1, 13.7)", () => {
  const EXACT = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

  it("pins every dependency to an exact version", () => {
    const loose = Object.entries(ALL_DEPS).filter(
      ([name, version]) =>
        !EXACT.test(version) && !(version === "workspace:*" && name.startsWith("@kiro-shorts/")),
    );
    expect(loose).toEqual([]);
  });

  it("declares @kiro-shorts/reel-player through workspace:* and no Remotion package", () => {
    expect(RUNTIME["@kiro-shorts/reel-player"]).toBe("workspace:*");
    expect(Object.keys(ALL_DEPS).filter((name) => /remotion/.test(name))).toEqual([]);
  });

  it("declares no fast-check dependency", () => {
    expect(Object.keys(ALL_DEPS)).not.toContain("fast-check");
  });
});
