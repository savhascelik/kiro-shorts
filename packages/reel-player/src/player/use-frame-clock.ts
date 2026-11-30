// React binding of FrameClock for `<Player>`: creates one clock per
// fps / duration / loop, re-renders on every frame and play state change,
// and stops the clock on unmount. The browser host is the only place that
// reads `performance.now` and schedules `requestAnimationFrame`.
import { useEffect, useMemo, useReducer, useRef } from "react";
import { FrameClock } from "./frame-clock";
import type { ClockHost } from "./frame-clock";
const BROWSER_HOST: ClockHost = {
  now: () => performance.now(),
  requestFrame: (callback) => requestAnimationFrame(callback),
  cancelFrame: (id) => cancelAnimationFrame(id),
};
/** Callbacks of the clock; the latest ones are used on every event. */
export interface FrameClockEvents {
  onFrame?: (frame: number) => void;
  onPlayingChange?: (playing: boolean) => void;
  onEnded?: () => void;
}
export interface UseFrameClockOptions {
  fps: number;
  durationInFrames: number;
  loop: boolean;
  /** Read when a clock is created. */
  initialFrame: number;
  /** Read when a clock is created. */
  initiallyMuted: boolean;
  events: FrameClockEvents;
}
/** The clock of a mounted `<Player>`. Read `frame` and `playing` from it while rendering. */
export function useFrameClock(options: UseFrameClockOptions): FrameClock {
  const { fps, durationInFrames, loop } = options;
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const events = useRef(options.events);
  events.current = options.events;
  const initial = useRef({ frame: options.initialFrame, muted: options.initiallyMuted });
  const clock = useMemo(
    () =>
      new FrameClock(BROWSER_HOST, {
        fps,
        durationInFrames,
        loop,
        initialFrame: initial.current.frame,
        muted: initial.current.muted,
        onFrame: (frame) => {
          rerender();
          events.current.onFrame?.(frame);
        },
        onPlayingChange: (playing) => {
          rerender();
          events.current.onPlayingChange?.(playing);
        },
        onEnded: () => events.current.onEnded?.(),
      }),
    [fps, durationInFrames, loop],
  );
  useEffect(() => () => clock.dispose(), [clock]);
  return clock;
}
