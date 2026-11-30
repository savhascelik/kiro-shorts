// Scales a fixed-size composition canvas to fit its parent, centred, keeping
// the aspect ratio. The parent size is measured with ResizeObserver; until
// the first measurement the canvas is drawn at scale 0.
import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
export interface ScaledCanvasProps {
  width: number;
  height: number;
  onClick?: (() => void) | undefined;
  children?: ReactNode;
}
const OUTER_STYLE: CSSProperties = Object.freeze({ position: "absolute", inset: 0, overflow: "hidden" });
/** Largest scale at which a `width` x `height` canvas fits `box`; 0 for an empty box. */
export function fitScale(box: { width: number; height: number }, width: number, height: number): number {
  if (!(box.width > 0 && box.height > 0 && width > 0 && height > 0)) return 0;
  return Math.min(box.width / width, box.height / height);
}
export function ScaledCanvas({ width, height, onClick, children }: ScaledCanvasProps) {
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const element = outer.current;
    if (element === null) return;
    setScale(fitScale({ width: element.clientWidth, height: element.clientHeight }, width, height));
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect !== undefined) setScale(fitScale(rect, width, height));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [width, height]);
  return (
    <div ref={outer} style={OUTER_STYLE} onClick={onClick}>
      <div
        data-testid="reel-canvas"
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width,
          height,
          overflow: "hidden",
          transform: `translate(-50%, -50%) scale(${scale})`,
          transformOrigin: "center center",
        }}
      >
        {children}
      </div>
    </div>
  );
}
