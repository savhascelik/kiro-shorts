// Channel page chrome. Like styles.ts: only `var(--vscode-*)` theme
// variables, no colour literals, gradients, transitions or animations. The
// thumbnails and the player carry the reel's own colours.
import type { CSSProperties } from "react";
/** Width of a thumbnail in the grid; the height keeps 9:16. */
export const THUMBNAIL_WIDTH = 180;
export const channelPageStyle: CSSProperties = {
  fontFamily: "var(--vscode-font-family)",
  fontSize: "var(--vscode-font-size)",
  color: "var(--vscode-foreground)",
  padding: "12px 16px",
  boxSizing: "border-box",
  minHeight: "100vh",
};
export const channelHeadingStyle: CSSProperties = { fontSize: 16, fontWeight: 600, margin: "0 0 10px" };
export const filterBarStyle: CSSProperties = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 14 };
/** A filter toggle; the pressed one uses the primary button colours. */
export function toggleStyle(pressed: boolean): CSSProperties {
  return {
    fontFamily: "inherit",
    fontSize: "inherit",
    padding: "4px 12px",
    borderRadius: 2,
    cursor: "pointer",
    border: "1px solid var(--vscode-button-border, var(--vscode-widget-border, transparent))",
    background: pressed ? "var(--vscode-button-background)" : "var(--vscode-button-secondaryBackground)",
    color: pressed ? "var(--vscode-button-foreground)" : "var(--vscode-button-secondaryForeground)",
  };
}
export const gridStyle: CSSProperties = {
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gridTemplateColumns: `repeat(auto-fill, minmax(${THUMBNAIL_WIDTH}px, 1fr))`,
  gap: 16,
};
/** A card: the play button (thumbnail and title) over the row of badges and actions. */
export const cardStyle: CSSProperties = { display: "flex", flexDirection: "column", gap: 6 };
export const cardPlayStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 6,
  width: "100%",
  padding: 0,
  textAlign: "left",
  fontFamily: "inherit",
  fontSize: "inherit",
  color: "inherit",
  background: "none",
  border: "1px solid transparent",
  cursor: "pointer",
};
export const thumbnailStyle: CSSProperties = {
  width: THUMBNAIL_WIDTH,
  height: Math.round((THUMBNAIL_WIDTH * 16) / 9),
  borderRadius: 6,
  border: "1px solid var(--vscode-widget-border, var(--vscode-panel-border))",
  background: "var(--vscode-editorWidget-background)",
};
export const cardTitleStyle: CSSProperties = {
  fontWeight: 600,
  width: THUMBNAIL_WIDTH,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};
export const badgeRowStyle: CSSProperties = { display: "flex", flexWrap: "wrap", gap: 4, width: THUMBNAIL_WIDTH };
export const cardActionsStyle: CSSProperties = { display: "flex", gap: 2, width: THUMBNAIL_WIDTH };
/** The Undo notice after a delete, fixed at the bottom of the page. */
export const undoNoticeStyle: CSSProperties = {
  position: "fixed",
  left: 16,
  bottom: 16,
  zIndex: 20,
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: "6px 10px",
  borderRadius: 4,
  color: "var(--vscode-notifications-foreground, var(--vscode-foreground))",
  background: "var(--vscode-notifications-background, var(--vscode-editorWidget-background))",
  border: "1px solid var(--vscode-notifications-border, var(--vscode-widget-border, var(--vscode-panel-border)))",
};
export const badgeStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 3,
  padding: "0 6px",
  borderRadius: 9,
  fontSize: 11,
  whiteSpace: "nowrap",
  color: "var(--vscode-badge-foreground)",
  background: "var(--vscode-badge-background)",
};
/** The player page: the playback bar over the large short. */
export const playerPageStyle: CSSProperties = {
  fontFamily: "var(--vscode-font-family)",
  fontSize: "var(--vscode-font-size)",
  color: "var(--vscode-foreground)",
  height: "100vh",
  display: "flex",
  flexDirection: "column",
  boxSizing: "border-box",
  background: "var(--vscode-editor-background)",
};
/** The fullscreen fallback: the player covers the whole panel while the host keeps Zen mode on. */
export const theaterStyle: CSSProperties = {
  ...playerPageStyle,
  position: "fixed",
  inset: 0,
  zIndex: 10,
};
export const playerBarStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 6,
  padding: "6px 10px",
  borderBottom: "1px solid var(--vscode-panel-border)",
};
export const counterStyle: CSSProperties = { color: "var(--vscode-descriptionForeground)", fontSize: 12, marginRight: "auto" };
