import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXTENSION_NAME, toShippingManifest, type Manifest } from "../build/shipping-manifest";

const WORKSPACE = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as Manifest;

describe("toShippingManifest", () => {
  it("renames the extension and keeps the publisher", () => {
    const shipped = toShippingManifest(WORKSPACE);
    expect(EXTENSION_NAME).toBe("kiro-shorts");
    expect(shipped["name"]).toBe("kiro-shorts");
    expect(shipped["publisher"]).toBe("savhascelik");
    expect(shipped["version"]).toBe(WORKSPACE["version"]);
    expect(shipped["contributes"]).toEqual(WORKSPACE["contributes"]);
  });

  it("drops workspace-only fields and keeps only engines.vscode", () => {
    const shipped = toShippingManifest({ ...WORKSPACE, engines: { vscode: "^1.100.0", node: ">=20" } });
    for (const field of ["private", "type", "scripts", "dependencies", "devDependencies"]) {
      expect(shipped).not.toHaveProperty(field);
    }
    expect(shipped["engines"]).toEqual({ vscode: "^1.100.0" });
  });

  it("does not mutate its input", () => {
    const input = structuredClone(WORKSPACE);
    const shipped = toShippingManifest(input);
    (shipped["contributes"] as { commands: unknown[] }).commands.push("extra");
    expect(input).toEqual(WORKSPACE);
  });
});
