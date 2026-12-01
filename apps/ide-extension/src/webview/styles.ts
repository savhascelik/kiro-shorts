// Panel chrome styles. Only `var(--vscode-*)` theme variables: no colour
// literals, gradients, transitions or animations. The one accent is
// `--vscode-textLink-foreground`. Colour, glow and motion belong to the reel.
import type { CSSProperties } from "react";
export const rootStyle: CSSProperties = {
  fontFamily: "var(--vscode-font-family)",
  fontSize: "var(--vscode-font-size)",
  color: "var(--vscode-foreground)",
  padding: "8px 12px",
};
export const mutedStyle: CSSProperties = {
  color: "var(--vscode-descriptionForeground)",
  fontSize: 12,
};
export const headingStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  fontSize: 13,
  fontWeight: 600,
  margin: "0 0 6px",
};
export const sectionTitleStyle: CSSProperties = {
  ...mutedStyle,
  textTransform: "uppercase",
  fontSize: 11,
  fontWeight: 600,
  margin: "12px 0 4px",
};
export const pathListStyle: CSSProperties = {
  ...mutedStyle,
  fontFamily: "var(--vscode-editor-font-family)",
  margin: "2px 0 8px",
  paddingLeft: 16,
  wordBreak: "break-all",
};
const buttonBase: CSSProperties = {
  fontFamily: "inherit",
  fontSize: "inherit",
  border: "1px solid var(--vscode-button-border, transparent)",
  borderRadius: 2,
  padding: "4px 10px",
  cursor: "pointer",
};
export const primaryButtonStyle: CSSProperties = {
  ...buttonBase,
  background: "var(--vscode-button-background)",
  color: "var(--vscode-button-foreground)",
};
export const secondaryButtonStyle: CSSProperties = {
  ...buttonBase,
  background: "var(--vscode-button-secondaryBackground)",
  color: "var(--vscode-button-secondaryForeground)",
};
export const linkButtonStyle: CSSProperties = {
  ...buttonBase,
  background: "none",
  border: "none",
  padding: "4px 2px",
  color: "var(--vscode-textLink-foreground)",
};
export const disabledStyle: CSSProperties = { opacity: 0.5, cursor: "default" };
export const buttonRowStyle: CSSProperties = { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 };
export const errorStyle: CSSProperties = { color: "var(--vscode-errorForeground)", margin: "8px 0 0" };
export const optionStyle: CSSProperties = { display: "flex", alignItems: "baseline", gap: 6, margin: "4px 0" };
export const selectStyle: CSSProperties = {
  fontFamily: "inherit",
  fontSize: "inherit",
  color: "var(--vscode-dropdown-foreground)",
  background: "var(--vscode-dropdown-background)",
  border: "1px solid var(--vscode-dropdown-border, transparent)",
  padding: "2px 4px",
  maxWidth: "100%",
};
export const iconButtonStyle: CSSProperties = {
  ...buttonBase,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 4,
  background: "none",
  border: "1px solid transparent",
  padding: "2px 4px",
  color: "var(--vscode-icon-foreground, var(--vscode-foreground))",
};
export const rangeStyle: CSSProperties = { flex: 1, minWidth: 0, accentColor: "var(--vscode-focusBorder)" };
export const monoStyle: CSSProperties = { fontFamily: "var(--vscode-editor-font-family)" };
export const ellipsisStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};
/** The full-height feed: one story at a time. */
export const feedStyle: CSSProperties = {
  fontFamily: "var(--vscode-font-family)",
  fontSize: "var(--vscode-font-size)",
  color: "var(--vscode-foreground)",
  position: "relative",
  height: "100vh",
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
};
export const feedItemStyle: CSSProperties = { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" };
export const topBarStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 6,
  padding: "4px 8px",
  borderBottom: "1px solid var(--vscode-panel-border)",
};
export const titleStyle: CSSProperties = { ...ellipsisStyle, fontWeight: 600 };
export const chipStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "0 6px",
  borderRadius: 9,
  border: "1px solid var(--vscode-widget-border, var(--vscode-panel-border))",
  color: "var(--vscode-descriptionForeground)",
  fontSize: 11,
  whiteSpace: "nowrap",
};
export const noticeStyle: CSSProperties = { ...mutedStyle, fontSize: 11, padding: "2px 8px" };
export const stageStyle: CSSProperties = {
  position: "relative",
  flex: 1,
  minHeight: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};
export const posterStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 8,
  padding: 16,
  textAlign: "center",
};
export const railStyle: CSSProperties = {
  position: "absolute",
  right: 6,
  bottom: 12,
  display: "flex",
  flexDirection: "column",
  gap: 10,
};
/** Glyph size of the rail's codicons. */
export const RAIL_ICON_SIZE = 22;
export const railButtonStyle: CSSProperties = {
  ...iconButtonStyle,
  width: 44,
  height: 44,
  borderRadius: 22,
  background: "var(--vscode-editorWidget-background)",
  border: "1px solid var(--vscode-widget-border, var(--vscode-panel-border))",
};
/** Below this fitted player height the rail uses its compact buttons. */
export const COMPACT_PLAYER_HEIGHT = 560;
export const COMPACT_RAIL_ICON_SIZE = 18;
export const compactRailStyle: CSSProperties = { ...railStyle, gap: 6 };
export const compactRailButtonStyle: CSSProperties = { ...railButtonStyle, width: 34, height: 34, borderRadius: 17 };
/** The top bar's Open channel and Settings buttons. */
export const topIconButtonStyle: CSSProperties = { ...iconButtonStyle, width: 28, height: 28, padding: 0 };
/** The New short cue at the top of the feed. */
export const cueStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 4,
  padding: "2px 8px",
  background: "var(--vscode-editorWidget-background)",
  borderBottom: "1px solid var(--vscode-panel-border)",
};
export const cueButtonStyle: CSSProperties = { ...linkButtonStyle, ...ellipsisStyle, textAlign: "left" };
export const progressStyle: CSSProperties = { display: "flex", padding: "4px 8px" };
export const drawerStyle: CSSProperties = {
  position: "absolute",
  top: 32,
  left: 8,
  right: 8,
  maxHeight: "60%",
  overflowY: "auto",
  zIndex: 2,
  padding: 4,
  background: "var(--vscode-editorWidget-background)",
  color: "var(--vscode-editorWidget-foreground, var(--vscode-foreground))",
  border: "1px solid var(--vscode-widget-border, var(--vscode-panel-border))",
  boxShadow: "0 2px 8px var(--vscode-widget-shadow)",
};
export const listStyle: CSSProperties = { listStyle: "none", margin: 0, padding: 0 };
/** A list row that is a button: full width, left aligned, list colours. */
export function rowButtonStyle(active: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "baseline",
    gap: 8,
    width: "100%",
    padding: "4px 6px",
    textAlign: "left",
    fontFamily: "inherit",
    fontSize: "inherit",
    color: active ? "var(--vscode-list-activeSelectionForeground, inherit)" : "inherit",
    background: active ? "var(--vscode-list-activeSelectionBackground)" : "none",
    border: "1px solid transparent",
    cursor: "pointer",
  };
}
