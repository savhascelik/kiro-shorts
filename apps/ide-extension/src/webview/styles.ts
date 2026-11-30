// Panel chrome styles. Only `var(--vscode-*)` theme variables: no colour
// literals, gradients, transitions or animations. The one accent is
// `--vscode-textLink-foreground`. Motion belongs to the reel alone.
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
export const cardStyle: CSSProperties = {
  border: "1px solid var(--vscode-widget-border, var(--vscode-panel-border))",
  borderRadius: 4,
  padding: 12,
  margin: "4px 0 12px",
};
export const compactRowStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: "6px 0",
  borderBottom: "1px solid var(--vscode-panel-border)",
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
export const buttonRowStyle: CSSProperties = { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 };
export const errorStyle: CSSProperties = { color: "var(--vscode-errorForeground)", margin: "8px 0 0" };
export const listStyle: CSSProperties = { listStyle: "none", margin: 0, padding: 0 };
export const itemStyle: CSSProperties = {
  padding: "6px 8px",
  margin: "0 -8px",
  borderRadius: 2,
  cursor: "default",
};
export const itemHoverStyle: CSSProperties = {
  background: "var(--vscode-list-hoverBackground)",
  color: "var(--vscode-list-hoverForeground, inherit)",
};
export const promptStyle: CSSProperties = {
  display: "-webkit-box",
  WebkitLineClamp: 2,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
  margin: "2px 0",
  wordBreak: "break-word",
};
export const metaStyle: CSSProperties = {
  ...mutedStyle,
  display: "flex",
  alignItems: "center",
  gap: 4,
  flexWrap: "wrap",
};
