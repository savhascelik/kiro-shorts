import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { recorderDiffers, refreshRecorder } from "../src/hooks/recorder-copy";
let base: string;
let installed: string;
let bundled: string;
beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "ks-copy-"));
  installed = join(base, "installed.mjs");
  bundled = join(base, "bundled.mjs");
});
afterEach(() => rmSync(base, { recursive: true, force: true }));
describe("recorder copies", () => {
  it("differs only when both files exist with different bytes", () => {
    expect(recorderDiffers(installed, bundled)).toBe(false);
    writeFileSync(bundled, "new\n");
    expect(recorderDiffers(installed, bundled)).toBe(false);
    writeFileSync(installed, "new\n");
    expect(recorderDiffers(installed, bundled)).toBe(false);
    writeFileSync(installed, "new\r\n");
    expect(recorderDiffers(installed, bundled)).toBe(true);
    rmSync(bundled);
    expect(recorderDiffers(installed, bundled)).toBe(false);
  });
  it("refreshes a stale copy with the bundled bytes", () => {
    writeFileSync(installed, "old\n");
    writeFileSync(bundled, "new\n");
    refreshRecorder(installed, bundled);
    expect(readFileSync(installed, "utf8")).toBe("new\n");
    expect(recorderDiffers(installed, bundled)).toBe(false);
  });
});
