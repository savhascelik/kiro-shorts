import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrentFrame, useVideoConfig } from "../../src/player/frame-context";
import { Player } from "../../src/player/Player";
import type { PlayerEvent, PlayerProps, PlayerRef } from "../../src/player/Player";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

type Props = { label: string };

function Composition({ label }: Props) {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  return <p data-testid="frame">{`${label}:${frame}:${fps}:${width}`}</p>;
}

function Throwing(_props: Props): never {
  throw new Error("secret-looking content");
}

function render(overrides: Partial<PlayerProps<Props>> = {}) {
  const ref = createRef<PlayerRef>();
  act(() =>
    root.render(
      <Player
        ref={ref}
        component={Composition}
        inputProps={{ label: "reel" }}
        compositionWidth={1080}
        compositionHeight={1920}
        fps={30}
        durationInFrames={90}
        {...overrides}
      />,
    ),
  );
  return ref;
}

const frameText = () => container.querySelector('[data-testid="frame"]')?.textContent;

describe("Player", () => {
  it("renders the composition at the initial frame with the video config", () => {
    render({ initialFrame: 12, className: "reel-player" });
    expect(frameText()).toBe("reel:12:30:1080");
    expect(container.querySelector(".reel-player")).not.toBeNull();
    expect(container.querySelector('[data-testid="player-controls"]')).toBeNull();
  });

  it("seeks, plays, pauses, and mutes through the ref", () => {
    const ref = render();
    const player = ref.current!;
    act(() => player.seekTo(40));
    expect(player.getCurrentFrame()).toBe(40);
    expect(frameText()).toBe("reel:40:30:1080");
    expect(player.isPlaying()).toBe(false);
    act(() => player.play());
    expect(player.isPlaying()).toBe(true);
    act(() => player.toggle());
    expect(player.isPlaying()).toBe(false);
    expect(player.isMuted()).toBe(true);
    act(() => player.unmute());
    expect(player.isMuted()).toBe(false);
    act(() => player.mute());
    expect(player.isMuted()).toBe(true);
  });

  it("sends frameupdate, play, and pause events until the listener is removed", () => {
    const ref = render();
    const player = ref.current!;
    const events: PlayerEvent[] = [];
    const listener = (event: PlayerEvent) => events.push(event);
    for (const type of ["frameupdate", "play", "pause"] as const) player.addEventListener(type, listener);
    act(() => player.seekTo(5));
    act(() => player.play());
    act(() => player.pause());
    expect(events).toEqual([
      { type: "frameupdate", frame: 5 },
      { type: "play", frame: 5 },
      { type: "pause", frame: 5 },
    ]);
    player.removeEventListener("frameupdate", listener);
    act(() => player.seekTo(6));
    expect(events).toHaveLength(3);
  });

  it("renders the controls and toggles from the play button", () => {
    const ref = render({ controls: true });
    const button = container.querySelector("button")!;
    expect(button.getAttribute("aria-label")).toBe("Play");
    expect(container.querySelector('input[type="range"]')?.getAttribute("aria-label")).toBe("Seek");
    expect(container.querySelector('[data-testid="player-controls"]')?.textContent).toContain("0:00 / 0:03");
    act(() => button.click());
    expect(ref.current!.isPlaying()).toBe(true);
    expect(button.getAttribute("aria-label")).toBe("Pause");
  });

  it("toggles on a canvas click only with clickToPlay", () => {
    const ref = render();
    const canvas = () => container.querySelector('[data-testid="reel-canvas"]') as HTMLElement;
    act(() => canvas().click());
    expect(ref.current!.isPlaying()).toBe(false);
    act(() => root.unmount());
    root = createRoot(container);
    const clickable = render({ clickToPlay: true });
    act(() => canvas().click());
    expect(clickable.current!.isPlaying()).toBe(true);
  });

  it("renders one hidden, muted audio element per track", () => {
    render({
      audioTracks: [
        { src: "/a.wav", from: 0, durationInFrames: 30 },
        { src: "/b.wav", from: 30, durationInFrames: 30 },
      ],
    });
    const audio = Array.from(container.querySelectorAll("audio"));
    expect(audio.map((element) => element.getAttribute("src"))).toEqual(["/a.wav", "/b.wav"]);
    expect(audio.every((element) => element.hidden && element.preload === "auto" && element.muted)).toBe(true);
  });

  it("shows errorFallback when the composition throws", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render({ component: Throwing, errorFallback: () => <p data-testid="fallback">Could not render</p> });
    expect(container.querySelector('[data-testid="fallback"]')?.textContent).toBe("Could not render");
    expect(container.textContent).not.toContain("secret-looking");
  });
});
