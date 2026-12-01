// Component tests for the Input_Bar (Requirements 3.8, 10.1, 13.3, 13.5):
// the file picker label, no URL field, file selection, This Repo, and Load
// Demo. Uses only react, react-dom/client, and vitest (no Testing Library).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FILE_ACCEPT, InputBar, type InputBarProps } from "./InputBar";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("InputBar", () => {
  let container: HTMLDivElement;
  let root: Root;

  const query = <T extends Element>(selector: string): T => {
    const element = container.querySelector<T>(selector);
    if (element === null) throw new Error(`missing ${selector}`);
    return element;
  };
  const buttonTexts = (): string[] =>
    Array.from(container.querySelectorAll("button")).map((b) => b.textContent ?? "");
  const button = (text: string): HTMLButtonElement => {
    const found = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === text,
    );
    if (found === undefined) throw new Error(`missing button ${text}`);
    return found;
  };

  function renderBar(overrides: Partial<InputBarProps> = {}): InputBarProps {
    const props: InputBarProps = {
      loading: false,
      onLoadFile: vi.fn(),
      onLoadDemo: vi.fn(),
      ...overrides,
    };
    act(() => root.render(<InputBar {...props} />));
    return props;
  }

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("renders the file picker label and the Load Demo button", () => {
    renderBar();
    const fileInput = query<HTMLInputElement>('input[type="file"]');
    expect(fileInput.closest("label")?.textContent).toBe("Load git log or storyboard file");
    expect(fileInput.accept).toBe(FILE_ACCEPT);
    expect(FILE_ACCEPT).toBe(".txt,.log,.patch,.diff,.json");
    expect(button("Load Demo").type).toBe("button");
  });

  it("has no URL field, Fetch or Cancel", () => {
    renderBar({ onLoadSelf: vi.fn() });
    expect(container.querySelector('input[type="url"]')).toBeNull();
    expect(container.querySelector("#repo-url")).toBeNull();
    expect(container.querySelector('button[type="submit"]')).toBeNull();
    expect(buttonTexts()).toEqual(["This Repo", "Load Demo"]);
  });

  it("calls onLoadFile with the selected file", () => {
    const props = renderBar();
    const fileInput = query<HTMLInputElement>('input[type="file"]');
    const file = new File(["commit abc\n"], "history.log", { type: "text/plain" });
    Object.defineProperty(fileInput, "files", { configurable: true, value: [file] });
    act(() => {
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(props.onLoadFile).toHaveBeenCalledTimes(1);
    expect(props.onLoadFile).toHaveBeenCalledWith(file);
  });

  it("calls onLoadSelf when This Repo is activated and hides it when absent", () => {
    renderBar();
    expect(buttonTexts()).not.toContain("This Repo");
    const props = renderBar({ onLoadSelf: vi.fn() });
    act(() => button("This Repo").click());
    expect(props.onLoadSelf).toHaveBeenCalledTimes(1);
  });

  it("calls onLoadDemo when Load Demo is activated", () => {
    const props = renderBar();
    act(() => button("Load Demo").click());
    expect(props.onLoadDemo).toHaveBeenCalledTimes(1);
  });
});
