import { beforeEach, describe, expect, it, vi } from "vitest";
import { createNeuralSetup } from "../src/host/tts/neural-setup";
import { progressReports, progressTitles } from "./vscode-stub";
beforeEach(() => {
  progressTitles.length = 0;
  progressReports.length = 0;
});
function setup(installed: boolean, install = vi.fn(async (options?: { onProgress?: (r: number, t: number) => void }) => options?.onProgress?.(50, 100))) {
  const store = { installed: vi.fn(() => installed), install, remove: vi.fn(() => true) };
  const stop = vi.fn();
  return { store, stop, apply: createNeuralSetup({ store, stop }) };
}
describe("createNeuralSetup", () => {
  it("downloads the model with a progress notification when it is turned on and missing", async () => {
    const { apply, store } = setup(false);
    expect(await apply(true)).toBeNull();
    expect(store.install).toHaveBeenCalledTimes(1);
    expect(progressTitles[0]).toMatch(/downloading the neural English voice \(\d+ MB, once\)/);
    expect(progressReports).toEqual([{ increment: 50, message: "50%" }]);
  });
  it("downloads nothing when the model is installed already", async () => {
    const { apply, store } = setup(true);
    expect(await apply(true)).toBeNull();
    expect(store.install).not.toHaveBeenCalled();
    expect(progressTitles).toEqual([]);
  });
  it("deletes the model and stops the runner when it is turned off", async () => {
    const { apply, store, stop } = setup(true);
    expect(await apply(false)).toBeNull();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(store.remove).toHaveBeenCalledTimes(1);
  });
  it("returns a message instead of throwing when the download fails or is cancelled", async () => {
    const failing = setup(false, vi.fn(async () => Promise.reject(new Error("SHA-256 mismatch for tokenizer.json"))));
    expect(await failing.apply(true)).toBe("The neural voice stays off: SHA-256 mismatch for tokenizer.json");
    const aborted = setup(false, vi.fn(async () => Promise.reject(Object.assign(new Error("x"), { name: "AbortError" }))));
    expect(await aborted.apply(true)).toBe("The neural voice stays off: the download was cancelled");
  });
});
