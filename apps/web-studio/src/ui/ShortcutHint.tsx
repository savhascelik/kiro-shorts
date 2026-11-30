/**
 * Keyboard shortcut hint (Requirement 12.5): ArrowUp/ArrowDown, Space, and
 * the Filter_Tabs arrow keys. Static text.
 */

export const SHORTCUT_HINT_TEXT =
  "↑/↓ or PageUp/PageDown: previous/next reel · Space or K: play/pause · ←/→, Home/End: move between tabs";

export function ShortcutHint() {
  return <p className="shortcut-hint">{SHORTCUT_HINT_TEXT}</p>;
}
