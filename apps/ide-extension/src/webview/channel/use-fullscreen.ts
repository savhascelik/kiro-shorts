// Fullscreen for the channel player. Native fullscreen on the stage when the
// document allows it; else, or when the request is refused, a theater layout
// that fills the panel while the host turns on Zen mode, which makes the
// window fullscreen (a webview iframe has no `fullscreen` permission in Kiro
// IDE or VS Code). The host's `layout` answer says whether it did, so leaving
// restores the layout only then; leaving the player leaves the theater too.
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { onHostMessage, postToHost } from "../vscode-api";
export interface Fullscreen {
  /** Native fullscreen or the theater layout is on. */
  active: boolean;
  theater: boolean;
  enter(): void;
  exit(): void;
  toggle(): void;
}
export function useFullscreen(stage: RefObject<HTMLElement | null>): Fullscreen {
  const [native, setNative] = useState(false);
  const [theater, setTheater] = useState(false);
  /** The host went fullscreen, or a fullscreen request is still unanswered. */
  const hosted = useRef(false);
  const restore = useCallback((): void => {
    if (!hosted.current) return;
    hosted.current = false;
    postToHost({ type: "fullscreen", on: false });
  }, []);
  useEffect(() => {
    const onChange = (): void => setNative(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    const unsubscribe = onHostMessage((message) => {
      if (message.type === "layout") hosted.current = message.fullscreen;
    });
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      unsubscribe();
      restore();
    };
  }, [restore]);
  const startTheater = useCallback((): void => {
    setTheater(true);
    hosted.current = true;
    postToHost({ type: "fullscreen", on: true });
  }, []);
  const enter = useCallback((): void => {
    const element = stage.current;
    if (document.fullscreenEnabled === true && element !== null && typeof element.requestFullscreen === "function") {
      element.requestFullscreen().catch(startTheater);
      return;
    }
    startTheater();
  }, [stage, startTheater]);
  const exit = useCallback((): void => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
      return;
    }
    setTheater(false);
    restore();
  }, [restore]);
  const active = native || theater;
  const toggle = useCallback((): void => (active ? exit() : enter()), [active, enter, exit]);
  return { active, theater, enter, exit, toggle };
}
