import { describe, expect, it } from "vitest";
import { evaluateNodeVersion } from "../src/host/node-check";

describe("evaluateNodeVersion", () => {
  it("accepts Node 20 and later", () => {
    expect(evaluateNodeVersion("v20.19.0\n")).toEqual({ ok: true, version: "v20.19.0" });
    expect(evaluateNodeVersion("v24.19.0")).toEqual({ ok: true, version: "v24.19.0" });
  });

  it("refuses older or unreadable versions", () => {
    expect(evaluateNodeVersion("v18.20.4\n")).toEqual({ ok: false, reason: "found Node.js v18.20.4" });
    expect(evaluateNodeVersion("")).toEqual({ ok: false, reason: '"node --version" printed ""' });
  });
});
