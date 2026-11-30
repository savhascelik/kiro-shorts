// A full-size, absolutely positioned flex column layer.
import type { CSSProperties, ReactNode } from "react";
/** Base style of an `<AbsoluteFill>` layer. */
export const ABSOLUTE_FILL_STYLE: CSSProperties = Object.freeze({
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  display: "flex",
  flexDirection: "column",
});
export interface AbsoluteFillProps {
  style?: CSSProperties;
  children?: ReactNode;
}
/** Fills its positioned parent; `style` is merged over the base style. */
export function AbsoluteFill({ style, children }: AbsoluteFillProps) {
  return <div style={style === undefined ? ABSOLUTE_FILL_STYLE : { ...ABSOLUTE_FILL_STYLE, ...style }}>{children}</div>;
}
