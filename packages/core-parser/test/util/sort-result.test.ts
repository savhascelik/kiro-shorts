import { describe, it, expect } from "vitest";
import {
  compareCodeUnits,
  sortByCodeUnits,
  ok,
  err,
} from "../../src/util/index";

// Unit tests for Code_Unit_Order helpers and Result constructors.
// Validates: Requirements 1.7, 1.8
describe("compareCodeUnits", () => {
  it("orders by UTF-16 code units, not locale", () => {
    // Uppercase code units (0x41..) sort before lowercase (0x61..).
    expect(compareCodeUnits("Z", "a")).toBe(-1);
    expect(compareCodeUnits("a", "Z")).toBe(1);
    expect(compareCodeUnits("abc", "abc")).toBe(0);
    // A prefix sorts before its extension.
    expect(compareCodeUnits("ab", "abc")).toBe(-1);
  });
});

describe("sortByCodeUnits", () => {
  it("sorts plain strings without mutating the input", () => {
    const input = ["b", "a", "B", "_", "a"];
    const sorted = sortByCodeUnits(input);
    expect(sorted).toEqual(["B", "_", "a", "a", "b"]);
    expect(input).toEqual(["b", "a", "B", "_", "a"]);
  });

  it("is stable for items with equal keys", () => {
    const items = [
      { key: "y", id: 1 },
      { key: "x", id: 2 },
      { key: "y", id: 3 },
      { key: "x", id: 4 },
    ];
    const sorted = sortByCodeUnits(items, (item) => item.key);
    expect(sorted.map((item) => item.id)).toEqual([2, 4, 1, 3]);
  });

  it("returns an empty array for empty input", () => {
    expect(sortByCodeUnits([])).toEqual([]);
  });
});

describe("ok / err", () => {
  it("build the two Result branches", () => {
    expect(ok(5)).toEqual({ ok: true, value: 5 });
    expect(err("bad")).toEqual({ ok: false, error: "bad" });
  });
});
