import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrentFrame, useVideoConfig } from "../../src/player/frame-context";
import { Thumbnail } from "../../src/player/Thumbnail";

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

function Composition({ label }: { label: string }) {
  const { durationInFrames } = useVideoConfig();
  return <p data-testid="frame">{`${label}:${useCurrentFrame()}/${durationInFrames}`}</p>;
}

function Throwing(_props: { label: string }): never {
  throw new Error("boom");
}

const BASE = {
  inputProps: { label: "still" },
  compositionWidth: 1080,
  compositionHeight: 1920,
  fps: 30,
  durationInFrames: 60,
};

describe("Thumbnail", () => {
  it("renders the composition at frameToDisplay, without controls or audio", () => {
    act(() => root.render(<Thumbnail {...BASE} component={Composition} frameToDisplay={25} />));
    expect(container.querySelector('[data-testid="frame"]')?.textContent).toBe("still:25/60");
    expect(container.querySelector("button, input, audio")).toBeNull();
  });

  it("shows errorFallback, or nothing, when the composition throws", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    act(() =>
      root.render(
        <Thumbnail {...BASE} component={Throwing} frameToDisplay={0} errorFallback={() => <i>empty</i>} />,
      ),
    );
    expect(container.textContent).toBe("empty");
    act(() => root.render(<Thumbnail {...BASE} component={Throwing} frameToDisplay={1} key="other" />));
    expect(container.textContent).toBe("");
  });
});
