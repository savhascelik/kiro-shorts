// Mounts the static showcase over the committed demo pack with a fetcher that
// serves the real JSON files and a generated WAV per beat (no network, no
// audio hardware). Uses only react, react-dom/client and vitest.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShowcaseApp } from "./ShowcaseApp";
import type { Fetcher } from "./load-pack";

vi.mock("./use-short-code", () => ({ useShortCode: () => null }));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const FILES = import.meta.glob<string>("../../../../showcase/demo-pack/**/*.json", { query: "?raw", import: "default", eager: true });
const PREFIX = "../../../../showcase/demo-pack/";

function wav(seconds: number): ArrayBuffer {
  const samples = 24000 * seconds;
  const buf = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(buf);
  const text = (at: number, value: string): void => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 24000, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples * 2, true);
  return buf;
}

const requested: string[] = [];
const fetcher: Fetcher = async (url) => {
  requested.push(url);
  const path = url.replace("./demo-pack/", "");
  if (path.endsWith(".wav")) return { ok: true, arrayBuffer: async () => wav(3) } as unknown as Response;
  const body = FILES[`${PREFIX}${path}`];
  if (body === undefined) return { ok: false, status: 404 } as unknown as Response;
  return { ok: true, json: async () => JSON.parse(body) as unknown } as unknown as Response;
};

let container: HTMLDivElement;
let root: Root;

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

const press = (key: string): Promise<void> =>
  act(async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });

beforeEach(async () => {
  requested.length = 0;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<ShowcaseApp fetcher={fetcher} location={{ search: "", hash: "" }} />);
  });
  await settle();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("ShowcaseApp", () => {
  it("lists the shorts of the pack and waits for a first key press or click", () => {
    const buttons = container.querySelectorAll("nav button");
    expect(buttons.length).toBeGreaterThanOrEqual(5);
    expect(buttons[0]?.getAttribute("aria-current")).toBe("true");
    expect(container.querySelector('[data-testid="pack-start"]')).not.toBeNull();
    expect(container.textContent).toContain("curated");
    const install = container.querySelector<HTMLAnchorElement>("a.pack-install");
    expect(install?.href).toBe("https://open-vsx.org/extension/savhascelik/kiro-shorts");
    expect(install?.rel).toContain("noopener");
  });

  it("plays with word-synced captions once started, and asks only for its own files", async () => {
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="pack-start"]')?.click());
    await settle();
    const caption = container.querySelector('[data-testid="synced-caption"]');
    expect(caption).not.toBeNull();
    // One word per token of the first beat. Playback has only just started, so the
    // active word is near the start; how near depends on machine load, so only
    // the range is checked (an exact index made this test flaky).
    const words = caption?.querySelectorAll("[data-word-state]").length ?? 0;
    expect(words).toBeGreaterThan(5);
    const active = Number(caption?.getAttribute("data-active-word"));
    expect(active).toBeGreaterThanOrEqual(-1);
    expect(active).toBeLessThan(words / 2);
    expect(container.querySelector('[data-testid="pack-start"]')).toBeNull();
    expect(container.querySelectorAll("audio").length).toBeGreaterThan(0);
    expect(requested.length).toBeGreaterThan(0);
    expect(requested.every((url) => url.startsWith("./demo-pack/"))).toBe(true);
  });

  it("runs a prompt in the simulated Kiro IDE, then plays the short with the Shorts +1 badge", async () => {
    expect(container.querySelector('[data-testid="sim-prompt"]')?.textContent?.length).toBeGreaterThan(10);
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="sim-run"]')?.click());
    await settle();
    expect(container.querySelector('[data-testid="kiro-sim"]')?.getAttribute("data-phase")).toBe("running");
    expect(container.querySelector('[data-testid="sim-log"]')?.textContent).toContain("UserPromptSubmit");
    expect(container.querySelector('[data-testid="pack-start"]')).toBeNull();
    await act(async () => container.querySelector<HTMLButtonElement>('[data-testid="sim-skip"]')?.click());
    await settle();
    expect(container.querySelector('[data-testid="shorts-badge"]')?.textContent).toBe("Shorts +1");
    expect(container.querySelector('[data-testid="synced-caption"]')).not.toBeNull();
    await act(async () => container.querySelectorAll<HTMLButtonElement>("nav button")[2]?.click());
    expect(container.querySelector('[data-testid="shorts-badge"]')).toBeNull();
    expect(container.querySelector('[data-testid="kiro-sim"]')?.getAttribute("data-phase")).toBe("idle");
  });

  it("moves with the keyboard and switches to a clean recording mode", async () => {
    await press("n");
    await settle();
    const buttons = container.querySelectorAll("nav button");
    expect(buttons[1]?.getAttribute("aria-current")).toBe("true");
    await press("r");
    expect(container.querySelector("main")?.getAttribute("data-recording")).toBe("true");
    expect(container.querySelector("nav")).toBeNull();
    expect(container.querySelector("header")).toBeNull();
    expect(container.querySelector("footer")).toBeNull();
    expect(container.querySelector('[data-testid="kiro-sim"]')).toBeNull();
    expect(container.querySelector('[data-testid="pack-stage"]')).not.toBeNull();
    await press("r");
    expect(container.querySelector("nav")).not.toBeNull();
  });
});

describe("ShowcaseApp with a broken pack", () => {
  it("says so instead of showing an empty stage", async () => {
    await act(async () => root.unmount());
    root = createRoot(container);
    const broken: Fetcher = async () => ({ ok: false, status: 404 }) as unknown as Response;
    await act(async () => {
      root.render(<ShowcaseApp fetcher={broken} location={{ search: "", hash: "" }} />);
    });
    await settle();
    expect(container.querySelector('[data-testid="showcase-status"]')?.textContent).toContain("could not be loaded");
  });
});
