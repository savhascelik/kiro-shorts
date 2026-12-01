import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { SyncedCaption } from "./SyncedCaption";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SPANS = [
  { word: "Come", from: 6, to: 20 },
  { word: "closer,", from: 20, to: 50 },
  { word: "friend.", from: 60, to: 90 },
];

async function states(frame: number): Promise<string[]> {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(<SyncedCaption spans={SPANS} frame={frame} persona="crypt-keeper" />));
  const out = [...container.querySelectorAll("[data-word-state]")].map((node) => node.getAttribute("data-word-state") ?? "");
  await act(async () => root.unmount());
  container.remove();
  return out;
}

describe("SyncedCaption", () => {
  it("lights the word whose time has come, as given by the word times", async () => {
    expect(await states(0)).toEqual(["upcoming", "upcoming", "upcoming"]);
    expect(await states(10)).toEqual(["active", "upcoming", "upcoming"]);
    expect(await states(25)).toEqual(["spoken", "active", "upcoming"]);
    // A pause between words keeps the last spoken word lit until the next starts.
    expect(await states(55)).toEqual(["spoken", "active", "upcoming"]);
    expect(await states(61)).toEqual(["spoken", "spoken", "active"]);
  });
});
