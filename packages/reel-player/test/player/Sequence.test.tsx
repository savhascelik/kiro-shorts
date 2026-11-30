import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AbsoluteFill } from "../../src/player/AbsoluteFill";
import { FrameContext, useCurrentFrame, useVideoConfig } from "../../src/player/frame-context";
import { Sequence } from "../../src/player/Sequence";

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
});

function FrameText({ id }: { id: string }) {
  return <span data-testid={id}>{useCurrentFrame()}</span>;
}

function renderAt(frame: number, node: React.ReactNode): void {
  act(() => root.render(<FrameContext.Provider value={frame}>{node}</FrameContext.Provider>));
}

function text(id: string): string | null {
  return container.querySelector(`[data-testid="${id}"]`)?.textContent ?? null;
}

describe("Sequence", () => {
  const slot = (
    <Sequence from={10} durationInFrames={5} name="slot">
      <FrameText id="local" />
    </Sequence>
  );

  it("renders nothing before and after its slot", () => {
    renderAt(9, slot);
    expect(text("local")).toBeNull();
    renderAt(15, slot);
    expect(text("local")).toBeNull();
  });

  it("gives its children the local frame from its first to its last frame", () => {
    renderAt(10, slot);
    expect(text("local")).toBe("0");
    renderAt(14, slot);
    expect(text("local")).toBe("4");
    expect(container.querySelector('[data-sequence="slot"]')).not.toBeNull();
  });

  it("nests relative to the enclosing sequence", () => {
    const nested = (
      <Sequence from={10}>
        <Sequence from={3} durationInFrames={2}>
          <FrameText id="inner" />
        </Sequence>
      </Sequence>
    );
    renderAt(12, nested);
    expect(text("inner")).toBeNull();
    renderAt(13, nested);
    expect(text("inner")).toBe("0");
    renderAt(14, nested);
    expect(text("inner")).toBe("1");
    renderAt(15, nested);
    expect(text("inner")).toBeNull();
  });
});

describe("AbsoluteFill and hooks", () => {
  it("fills its parent and merges the style", () => {
    act(() => root.render(<AbsoluteFill style={{ backgroundColor: "rgb(1, 2, 3)" }}>x</AbsoluteFill>));
    const fill = container.firstElementChild as HTMLElement;
    expect(fill.style.position).toBe("absolute");
    expect(fill.style.width).toBe("100%");
    expect(fill.style.flexDirection).toBe("column");
    expect(fill.style.backgroundColor).toBe("rgb(1, 2, 3)");
  });

  it("useVideoConfig throws outside a player", () => {
    function Reader() {
      useVideoConfig();
      return null;
    }
    let caught: unknown;
    const failing = createRoot(document.createElement("div"), {
      onUncaughtError: (error) => {
        caught = error;
      },
    });
    try {
      act(() => failing.render(<Reader />));
    } catch (error) {
      caught = error;
    }
    expect(String(caught)).toMatch(/useVideoConfig/);
    act(() => failing.unmount());
  });
});
