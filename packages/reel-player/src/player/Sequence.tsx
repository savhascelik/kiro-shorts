// A time slot of a composition: renders its children only while
// `from <= frame < from + durationInFrames`, with the local frame
// `frame - from` in context, so nested reads start at 0.
import type { ReactNode } from "react";
import { ABSOLUTE_FILL_STYLE } from "./AbsoluteFill";
import { FrameContext, useCurrentFrame } from "./frame-context";
export interface SequenceProps {
  /** First frame of the slot, relative to the enclosing frame; defaults to 0. */
  from?: number;
  /** Length of the slot in frames; defaults to no end. */
  durationInFrames?: number;
  /** Label for debugging, written to `data-sequence`. */
  name?: string;
  children?: ReactNode;
}
export function Sequence({ from = 0, durationInFrames = Infinity, name, children }: SequenceProps) {
  const frame = useCurrentFrame();
  if (frame < from || frame >= from + durationInFrames) return null;
  return (
    <FrameContext.Provider value={frame - from}>
      <div data-sequence={name} style={ABSOLUTE_FILL_STYLE}>
        {children}
      </div>
    </FrameContext.Provider>
  );
}
