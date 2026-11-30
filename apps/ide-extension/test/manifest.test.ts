// Checks the workspace manifest that the packaging CLI turns into the
// extension's shipping manifest.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COMMAND_IDS } from "../src/extension";

interface Manifest {
  version?: string;
  activationEvents?: string[];
  contributes?: {
    commands?: { command: string; title: string }[];
    viewsContainers?: { activitybar?: { id: string; title: string; icon: string }[] };
    views?: Record<string, { type?: string; id: string; name: string }[]>;
    menus?: Record<string, { command: string; when?: string; group?: string }[]>;
  };
  license?: string;
  publisher?: string;
  main?: string;
  engines?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

const MANIFEST = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as Manifest;
const EXACT = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** [major, minor, patch] of a plain or caret version. */
function versionParts(version: string): number[] {
  return version.replace(/^\^/, "").split(".").map(Number);
}

function compareVersions(a: number[], b: number[]): number {
  for (let i = 0; i < 3; i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

describe("ide-extension manifest", () => {
  it("is MIT licensed and published as savhascelik", () => {
    expect(MANIFEST.license).toBe("MIT");
    expect(MANIFEST.publisher).toBe("savhascelik");
  });

  it("targets VS Code ^1.100.0 with @types/vscode at or below the floor", () => {
    const floor = MANIFEST.engines?.["vscode"];
    expect(floor).toBe("^1.100.0");
    const types = MANIFEST.devDependencies?.["@types/vscode"];
    expect(types).toMatch(EXACT);
    expect(compareVersions(versionParts(types ?? ""), versionParts(floor ?? ""))).toBeLessThanOrEqual(0);
  });

  it("points main into dist/host", () => {
    expect(MANIFEST.main).toMatch(/^\.\/dist\/host\//);
  });

  it("pins every dependency exactly or with workspace:*", () => {
    const all = { ...MANIFEST.dependencies, ...MANIFEST.devDependencies };
    const loose = Object.entries(all).filter(
      ([name, version]) =>
        !EXACT.test(version) && !(version === "workspace:*" && name.startsWith("@kiro-shorts/")),
    );
    expect(loose).toEqual([]);
  });

  it("is version 0.1.0 and activates on startup", () => {
    expect(MANIFEST.version).toBe("0.1.0");
    expect(MANIFEST.activationEvents).toEqual(["onStartupFinished"]);
  });

  it("declares no Remotion package", () => {
    const all = Object.keys({ ...MANIFEST.dependencies, ...MANIFEST.devDependencies });
    expect(all.filter((name) => /remotion/.test(name))).toEqual([]);
    expect(MANIFEST.dependencies?.["@vscode/codicons"]).toBe("0.0.45");
  });

  it("contributes the Activity Bar container with an existing icon and one webview view", () => {
    const containers = MANIFEST.contributes?.viewsContainers?.activitybar ?? [];
    expect(containers).toEqual([{ id: "kiroShorts", title: "Kiro Shorts", icon: "media/kiro-shorts.svg" }]);
    expect(existsSync(new URL("../media/kiro-shorts.svg", import.meta.url))).toBe(true);
    expect(MANIFEST.contributes?.views).toEqual({
      kiroShorts: [{ type: "webview", id: "kiroShorts.reels", name: "Reels" }],
    });
  });

  it("declares exactly the commands that activate() registers", () => {
    const commands = MANIFEST.contributes?.commands ?? [];
    expect(commands.map((entry) => entry.command)).toEqual([...COMMAND_IDS]);
    expect(commands.find((entry) => entry.command === "kiroShorts.openPanel")?.title).toBe("Kiro Shorts: Open Reels");
  });

  it("puts setup and remove in the view title menu, outside the navigation group", () => {
    const entries = MANIFEST.contributes?.menus?.["view/title"] ?? [];
    expect(entries.map((entry) => entry.command)).toEqual(["kiroShorts.setupRecording", "kiroShorts.removeRecording"]);
    for (const entry of entries) {
      expect(entry.when).toBe("view == kiroShorts.reels");
      expect(entry.group ?? "").not.toMatch(/^navigation/);
    }
  });
});
