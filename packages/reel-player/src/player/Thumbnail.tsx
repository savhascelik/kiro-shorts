// `<Thumbnail>`: one still frame of a composition, scaled to fit. It has no
// clock, no audio, and no controls.
import { createElement, useMemo } from "react";
import type { ComponentType, CSSProperties, ReactNode } from "react";
import { FrameContext, VideoConfigContext } from "./frame-context";
import type { VideoConfig } from "./frame-context";
import { RenderBoundary } from "./RenderBoundary";
import { ScaledCanvas } from "./ScaledCanvas";
export interface ThumbnailProps<P extends object> {
  component: ComponentType<P>;
  inputProps: P;
  compositionWidth: number;
  compositionHeight: number;
  fps: number;
  durationInFrames: number;
  frameToDisplay: number;
  /** Shown instead of the canvas when the composition throws. */
  errorFallback?: () => ReactNode;
  style?: CSSProperties;
}
export function Thumbnail<P extends object>(props: ThumbnailProps<P>) {
  const { compositionWidth, compositionHeight, fps, durationInFrames } = props;
  const config = useMemo<VideoConfig>(
    () => ({ width: compositionWidth, height: compositionHeight, fps, durationInFrames }),
    [compositionWidth, compositionHeight, fps, durationInFrames],
  );
  return (
    <div style={{ position: "relative", overflow: "hidden", ...props.style }}>
      <RenderBoundary fallback={props.errorFallback}>
        <ScaledCanvas width={compositionWidth} height={compositionHeight}>
          <VideoConfigContext.Provider value={config}>
            <FrameContext.Provider value={props.frameToDisplay}>
              {createElement(props.component, props.inputProps)}
            </FrameContext.Provider>
          </VideoConfigContext.Provider>
        </ScaledCanvas>
      </RenderBoundary>
    </div>
  );
}
