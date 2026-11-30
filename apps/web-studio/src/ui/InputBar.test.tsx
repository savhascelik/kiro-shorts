// Component tests for the Input_Bar (Requirements 3.8, 9.1–9.3, 9.8, 10.1,
// 13.3, 13.5): label texts, inline URL error wired through the real
// studioReducer + useFeedLoader validation path with zero fetch calls, form
// submission, loading states, file selection, and Load Demo.
// Uses only react, react-dom/client, and vitest (no Testing Library).
import { act, useReducer } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildDemoFeed } from "../feed/load-demo";
import { repoUrlErrorMessage } from "../feed/messages";
import { useFeedLoader } from "../feed/use-feed-loader";
import { FILE_ACCEPT, InputBar, type InputBarProps } from "./InputBar";
import { initialStudioState, studioReducer } from "./studio-reducer";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/** Sets a controlled input's value the way React 19 observes it in jsdom. */
function typeInto(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/** Studio wiring: real reducer and Feed_Loader, with a fetch test double. */
function StudioHarness({ fetchImpl }: { fetchImpl: typeof fetch }) {
  const [state, dispatch] = useReducer(studioReducer, buildDemoFeed(), initialStudioState);
  const loader = useFeedLoader(dispatch, fetchImpl);
  return (
    <InputBar
      loading={state.loadStatus === "loading"}
      urlError={state.urlError === undefined ? undefined : repoUrlErrorMessage(state.urlError)}
      onFetch={loader.fetchRepo}
      onCancel={loader.cancel}
      onLoadFile={loader.loadFile}
      onLoadDemo={loader.loadDemo}
    />
  );
}

describe("InputBar", () => {
  let container: HTMLDivElement;
  let root: Root;

  const query = <T extends Element>(selector: string): T => {
    const element = container.querySelector<T>(selector);
    if (element === null) throw new Error(`missing ${selector}`);
    return element;
  };
  const button = (text: string): HTMLButtonElement => {
    const found = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === text,
    );
    if (found === undefined) throw new Error(`missing button ${text}`);
    return found;
  };
  const urlInput = (): HTMLInputElement => query<HTMLInputElement>("#repo-url");

  function renderBar(overrides: Partial<InputBarProps> = {}): InputBarProps {
    const props: InputBarProps = {
      loading: false,
      onFetch: vi.fn(),
      onCancel: vi.fn(),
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

  it("renders the URL field label, the file picker label, and the buttons", () => {
    renderBar();
    const urlLabel = query<HTMLLabelElement>('label[for="repo-url"]');
    expect(urlLabel.textContent).toBe("Public GitHub repository URL");
    expect(urlLabel.control).toBe(urlInput());

    const fileInput = query<HTMLInputElement>('input[type="file"]');
    expect(fileInput.closest("label")?.textContent).toBe("Load git log or storyboard file");
    expect(fileInput.accept).toBe(FILE_ACCEPT);
    expect(FILE_ACCEPT).toBe(".txt,.log,.patch,.diff,.json");

    expect(button("Fetch").type).toBe("submit");
    expect(button("Cancel").type).toBe("button");
    expect(button("Load Demo").type).toBe("button");
  });

  it("shows the inline error with aria-describedby and makes zero fetch calls for an invalid URL", () => {
    const fetchSpy = vi.fn();
    act(() => root.render(<StudioHarness fetchImpl={fetchSpy as unknown as typeof fetch} />));
    expect(urlInput().getAttribute("aria-invalid")).toBeNull();
    expect(container.querySelector("#repo-url-error")).toBeNull();

    act(() => typeInto(urlInput(), "  http://example.com/owner/repo  "));
    act(() => button("Fetch").click());

    const message = query<HTMLParagraphElement>("#repo-url-error");
    expect(message.textContent).toBe(repoUrlErrorMessage("unsupported-scheme"));
    expect(urlInput().getAttribute("aria-invalid")).toBe("true");
    expect(urlInput().getAttribute("aria-describedby")).toBe("repo-url-error");
    expect(fetchSpy).not.toHaveBeenCalled();
    // Validation failed before any load started, so Fetch stays enabled.
    expect(button("Fetch").disabled).toBe(false);
  });

  it("submits the form on Enter with the trimmed URL", () => {
    const props = renderBar();
    const input = urlInput();
    act(() => typeInto(input, "  https://github.com/owner/repo  "));
    // The URL field sits in the form whose default button is Fetch, so Enter
    // triggers implicit submission. jsdom does not emulate implicit submission
    // from a key event, so submit the form the way Enter does.
    expect(input.form).toBe(query<HTMLFormElement>("form"));
    expect(input.form?.querySelector('button[type="submit"]')).toBe(button("Fetch"));
    act(() => input.form?.requestSubmit());
    expect(props.onFetch).toHaveBeenCalledTimes(1);
    expect(props.onFetch).toHaveBeenCalledWith("https://github.com/owner/repo");
  });

  it("enables Fetch and disables Cancel when idle", () => {
    renderBar({ loading: false });
    expect(button("Fetch").disabled).toBe(false);
    expect(button("Cancel").disabled).toBe(true);
  });

  it("disables Fetch, enables Cancel, and ignores submit while loading", () => {
    const props = renderBar({ loading: true });
    expect(button("Fetch").disabled).toBe(true);
    expect(button("Cancel").disabled).toBe(false);

    act(() => query<HTMLFormElement>("form").requestSubmit());
    expect(props.onFetch).not.toHaveBeenCalled();

    act(() => button("Cancel").click());
    expect(props.onCancel).toHaveBeenCalledTimes(1);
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

  it("calls onLoadDemo when Load Demo is activated", () => {
    const props = renderBar();
    act(() => button("Load Demo").click());
    expect(props.onLoadDemo).toHaveBeenCalledTimes(1);
    expect(props.onFetch).not.toHaveBeenCalled();
  });
});
