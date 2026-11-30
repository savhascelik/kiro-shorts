// Mute_Button and Reel_Player sound props (narrator-voice Requirements 9.1–9.4).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Reel } from "@kiro-shorts/core-parser";
import { MUTE_LABEL, MuteButton, UNMUTE_LABEL } from "./MuteButton";
import { ReelPlayer } from "./ReelPlayer";

const player = vi.hoisted(() => ({
  props: [] as Record<string, unknown>[],
  muted: true,
  mute: () => undefined as void,
  unmute: () => undefined as void,
}));

vi.mock("@kiro-shorts/reel-player", async (importOriginal) => {
  const React = await import("react");
  function Player(props: Record<string, unknown> & { ref?: React.Ref<unknown> }) {
    player.props.push(props);
    React.useImperativeHandle(props.ref, () => ({
      seekTo: () => undefined,
      play: () => undefined,
      toggle: () => undefined,
      isMuted: () => player.muted,
      mute: () => {
        player.muted = true;
        player.mute();
      },
      unmute: () => {
        player.muted = false;
        player.unmute();
      },
    }));
    return React.createElement("div", { "data-testid": "player" });
  }
  return { ...(await importOriginal<typeof import("@kiro-shorts/reel-player")>()), Player };
});

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const REEL: Reel = {
  id: "r1",
  kind: "commit-magic-move",
  title: "t",
  durationInFrames: 30,
  scenes: [{ kind: "problem", durationInFrames: 30, audioSrc: "r00-s00.wav" }],
};

let root: Root | undefined;
let container: HTMLElement;

function render(node: React.ReactNode): void {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(node));
}

afterEach(() => {
  act(() => root?.unmount());
  container.remove();
  player.props = [];
  player.muted = true;
});

describe("MuteButton", () => {
  it("labels and presses for both states, and calls onToggle", () => {
    const onToggle = vi.fn();
    render(<MuteButton muted onToggle={onToggle} />);
    const button = container.querySelector("button")!;
    expect(button.getAttribute("aria-label")).toBe(UNMUTE_LABEL);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    act(() => button.click());
    expect(onToggle).toHaveBeenCalledTimes(1);
    act(() => root?.render(<MuteButton muted={false} onToggle={onToggle} />));
    expect(button.getAttribute("aria-label")).toBe(MUTE_LABEL);
    expect(button.getAttribute("aria-pressed")).toBe("true");
  });
});

describe("ReelPlayer sound", () => {
  it("starts muted and passes the narration clips as audio tracks", () => {
    render(<ReelPlayer reel={REEL} code={[]} reducedMotion />);
    const props = player.props[0]!;
    expect(props["initiallyMuted"]).toBe(true);
    const tracks = props["audioTracks"] as { src: string }[];
    expect(tracks).toHaveLength(1);
    expect(tracks[0]?.src).toMatch(/showcase\/audio\/r00-s00\.wav$/);
  });

  it("unmutes and mutes through the Player ref without remounting", () => {
    const unmute = vi.spyOn(player, "unmute");
    const mute = vi.spyOn(player, "mute");
    render(<ReelPlayer reel={REEL} code={[]} reducedMotion muted />);
    act(() => root?.render(<ReelPlayer reel={REEL} code={[]} reducedMotion muted={false} />));
    expect(unmute).toHaveBeenCalledTimes(1);
    act(() => root?.render(<ReelPlayer reel={REEL} code={[]} reducedMotion muted />));
    expect(mute).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll('[data-testid="player"]')).toHaveLength(1);
  });

  it("never writes to browser storage", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    render(<ReelPlayer reel={REEL} code={[]} reducedMotion muted={false} />);
    expect(setItem).not.toHaveBeenCalled();
  });
});
