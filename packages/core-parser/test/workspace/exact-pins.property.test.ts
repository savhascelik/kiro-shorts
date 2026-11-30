import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { listManifests, type ManifestEntry } from "./helpers.ts";

// Feature: monorepo-foundation, Property 2: All declared tool and dependency versions are exact
// **Validates: Requirements 2.2, 2.5, 4.5, 5.3, 5.4, 10.6**

/** Exact semver: MAJOR.MINOR.PATCH with optional pre-release and build metadata. */
const EXACT_SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;

/** Range operators and wildcards that must never appear in a pinned version. */
const FORBIDDEN = /[\^~><*]|^latest$|(^|\.)x(\.|$)/i;

const DEP_FIELDS = ["dependencies", "devDependencies", "optionalDependencies"] as const;
type DepField = (typeof DEP_FIELDS)[number];

interface PinRow {
  manifest: string;
  field: DepField;
  name: string;
  version: string;
}

function isExactVersion(version: string): boolean {
  return EXACT_SEMVER.test(version) && !FORBIDDEN.test(version);
}

function collectPins(manifests: ManifestEntry[]): PinRow[] {
  const rows: PinRow[] = [];
  for (const { path, json } of manifests) {
    for (const field of DEP_FIELDS) {
      for (const [name, version] of Object.entries(json[field] ?? {})) {
        if (version.startsWith("workspace:")) continue;
        rows.push({ manifest: path, field, name, version });
      }
    }
  }
  return rows;
}

const manifests = listManifests();
const pins = collectPins(manifests);
const root = manifests.find((m) => m.dir === ".");

describe("Property 2: all declared tool and dependency versions are exact", () => {
  it("finds at least one non-workspace dependency to check", () => {
    expect(pins.length).toBeGreaterThan(0);
  });

  it.each(pins)("$manifest $field $name@$version is an exact semver pin", ({ version }) => {
    expect(version).toMatch(EXACT_SEMVER);
    expect(version).not.toMatch(FORBIDDEN);
  });

  it("holds for every pin sampled across 100 runs", () => {
    fc.assert(
      fc.property(fc.constantFrom(...pins), (row) => isExactVersion(row.version)),
      { numRuns: 100 },
    );
  });

  it("root packageManager is pnpm@<exact semver> and equals pnpm@10.9.0", () => {
    expect(root).toBeDefined();
    const packageManager = root?.json.packageManager;
    expect(typeof packageManager).toBe("string");
    const match = /^pnpm@(.+)$/.exec(packageManager ?? "");
    expect(match).not.toBeNull();
    expect(isExactVersion(match?.[1] ?? "")).toBe(true);
    expect(packageManager).toBe("pnpm@10.9.0");
  });

  it("the exact-version predicate rejects range prefixes and wildcards", () => {
    const semver = fc
      .tuple(fc.nat(99), fc.nat(99), fc.nat(99))
      .map(([a, b, c]) => `${a}.${b}.${c}`);
    const prefix = fc.constantFrom("^", "~", ">", ">=", "<", "<=", "=>");
    fc.assert(
      fc.property(semver, prefix, (v, p) => isExactVersion(v) && !isExactVersion(`${p}${v}`)),
      { numRuns: 100 },
    );
    for (const bad of ["*", "x", "latest", "1.x", "1.2.x", "1.x.0", "1.2", "1"]) {
      expect(isExactVersion(bad)).toBe(false);
    }
  });
});
