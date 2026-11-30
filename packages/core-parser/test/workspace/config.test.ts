// Example tests for the workspace configuration files and package manifests.
// Validates: Requirements 1.1, 2.1, 2.3, 2.4, 3.1, 3.2, 3.3, 3.4, 4.1, 4.3, 4.4,
// 5.1, 5.2, 5.3, 5.4, 5.8, 5.12, 5.13
import { describe, expect, it } from "vitest";
import { readJson, readText, splitLines, type PackageManifest } from "./helpers.ts";

interface Tsconfig {
  extends?: string;
  compilerOptions?: Record<string, unknown>;
}

/** Leading major version of an exact or caret/tilde-free version string. */
function majorOf(version: string | undefined): number {
  const match = /^(\d+)\./.exec(version ?? "");
  return match?.[1] === undefined ? Number.NaN : Number(match[1]);
}

describe("tsconfig.base.json (Requirements 3.1–3.4)", () => {
  const base = readJson<Tsconfig>("tsconfig.base.json");
  const options = base.compilerOptions ?? {};

  it.each([
    ["strict", true],
    ["noUncheckedIndexedAccess", true],
    ["noImplicitOverride", true],
    ["target", "ES2022"],
    ["module", "ESNext"],
    ["moduleResolution", "bundler"],
    ["declaration", true],
    ["sourceMap", true],
    ["esModuleInterop", true],
    ["skipLibCheck", true],
    ["forceConsistentCasingInFileNames", true],
    ["verbatimModuleSyntax", true],
  ] as const)("sets %s to %j", (key, value) => {
    expect(options[key]).toBe(value);
  });

  it("contains none of the options removed in TypeScript 7", () => {
    expect(options).not.toHaveProperty("baseUrl");
    expect(options).not.toHaveProperty("outFile");
    const resolution = String(options["moduleResolution"] ?? "").toLowerCase();
    expect(["node", "node10"]).not.toContain(resolution);
    expect(String(options["target"] ?? "").toLowerCase()).not.toBe("es5");
  });
});

describe("apps/web-studio/tsconfig.json (Requirement 5.8)", () => {
  it("sets jsx to react-jsx", () => {
    const tsconfig = readJson<Tsconfig>("apps/web-studio/tsconfig.json");
    expect(tsconfig.compilerOptions?.["jsx"]).toBe("react-jsx");
  });
});

describe("root package.json (Requirements 2.1, 2.3, 2.4)", () => {
  const root = readJson<PackageManifest>("package.json");

  it("declares the name and private flag", () => {
    expect(root.name).toBe("kiro-shorts");
    expect(root.private).toBe(true);
  });

  it("pins pnpm 10.9.0 through packageManager", () => {
    expect(root.packageManager).toBe("pnpm@10.9.0");
  });

  it("requires Node.js major version 20 or later", () => {
    const range = root.engines?.["node"] ?? "";
    const match = /^>=\s*(\d+)/.exec(range.trim());
    expect(match, `engines.node should be a ">=" range, got "${range}"`).not.toBeNull();
    expect(Number(match?.[1])).toBe(20);
  });

  it.each([
    ["build", "pnpm -r run build"],
    ["typecheck", "pnpm -r run typecheck"],
    ["test", "pnpm -r run test"],
  ] as const)("fans out the %s script to every package", (script, command) => {
    expect(root.scripts?.[script]).toBe(command);
  });
});

describe("packages/core-parser/package.json (Requirements 4.1, 4.3, 4.4)", () => {
  const core = readJson<PackageManifest>("packages/core-parser/package.json");

  it("declares the name, license, and module type", () => {
    expect(core.name).toBe("@kiro-shorts/core-parser");
    expect(core.license).toBe("MIT");
    expect(core.type).toBe("module");
  });

  it.each([
    ["build", "tsc"],
    // core-parser-engine design: also typecheck the test/ tree (Requirement 1.5).
    ["typecheck", "tsc --noEmit && tsc --noEmit -p test/tsconfig.json"],
    ["test", "vitest run"],
  ] as const)("defines the %s script as %j", (script, command) => {
    expect(core.scripts?.[script]).toBe(command);
  });

  it("points types and exports at the compiled dist output", () => {
    expect(core.types).toBe("./dist/index.d.ts");
    const exportsMap = core.exports as Record<string, Record<string, string>> | undefined;
    const entry = exportsMap?.["."];
    expect(entry).toBeDefined();
    expect(entry?.["types"]).toBe("./dist/index.d.ts");
    expect(entry?.["default"]).toMatch(/^\.\/dist\/.+\.js$/);
    const allowed = new Set(["source", "types", "default"]);
    for (const condition of Object.keys(entry ?? {})) {
      expect(allowed.has(condition), `unexpected export condition "${condition}"`).toBe(true);
    }
    if (entry?.["source"] !== undefined) expect(entry["source"]).toBe("./src/index.ts");
  });

  it("declares no runtime dependencies", () => {
    expect(Object.keys(core.dependencies ?? {})).toEqual([]);
  });
});

describe("apps/web-studio/package.json (Requirements 5.1–5.4, 5.12, 5.13)", () => {
  const web = readJson<PackageManifest>("apps/web-studio/package.json");

  it("declares the name, private flag, license, and module type", () => {
    expect(web.name).toBe("@kiro-shorts/web-studio");
    expect(web.private).toBe(true);
    expect(web.license).toBe("MIT");
    expect(web.type).toBe("module");
  });

  it.each([
    ["dev", "vite"],
    ["build", "tsc --noEmit && vite build"],
    ["typecheck", "tsc --noEmit"],
    ["test", "vitest run"],
  ] as const)("defines the %s script as %j", (script, command) => {
    expect(web.scripts?.[script]).toBe(command);
  });

  it("depends on core-parser through the workspace: protocol", () => {
    expect(web.dependencies?.["@kiro-shorts/core-parser"]).toMatch(/^workspace:/);
  });

  it.each(["react", "react-dom"])("declares %s at major version 19", (name) => {
    expect(majorOf(web.dependencies?.[name])).toBe(19);
  });

  it.each(["vite", "@vitejs/plugin-react", "vitest", "@types/react", "@types/react-dom", "jsdom"])(
    "declares %s as a devDependency",
    (name) => {
      expect(web.devDependencies?.[name]).toBeDefined();
    },
  );
});

describe("apps/web-studio/vite.config.ts (Requirement 5.13)", () => {
  it("runs Vitest in the jsdom environment", () => {
    const text = readText("apps/web-studio/vite.config.ts");
    expect(text).toMatch(/\benvironment\s*:\s*["']jsdom["']/);
  });
});

describe("pnpm-workspace.yaml (Requirement 1.1)", () => {
  const lines = splitLines(readText("pnpm-workspace.yaml")).filter(
    (line) => line.trim() !== "" && !line.trimStart().startsWith("#"),
  );

  it("has only the top-level packages key", () => {
    const topLevelKeys = lines
      .filter((line) => /^\S/.test(line))
      .map((line) => /^([^:\s]+)\s*:/.exec(line)?.[1]);
    expect(topLevelKeys).toEqual(["packages"]);
  });

  it("lists exactly the packages/* and apps/* globs", () => {
    const globs = lines
      .filter((line) => /^\s+-\s/.test(line))
      .map((line) => line.replace(/^\s+-\s+/, "").trim().replace(/^["']|["']$/g, ""));
    expect([...globs].sort()).toEqual(["apps/*", "packages/*"]);
  });
});
