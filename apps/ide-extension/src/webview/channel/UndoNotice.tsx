// The notice after a delete: "Short deleted." with Undo, for UNDO_NOTICE_MS.
// The host keeps the deleted short for a minute, so Undo inside the notice
// always works. Mount it with the story id as `key` to restart the timer.
import { useEffect } from "react";
import { Codicon } from "../Codicon";
import { linkButtonStyle } from "../styles";
import { undoNoticeStyle } from "./channel-styles";
/** How long the Undo notice stays. */
export const UNDO_NOTICE_MS = 6000;
export interface UndoNoticeProps {
  onUndo: () => void;
  /** The notice timed out. */
  onDone: () => void;
}
export function UndoNotice({ onUndo, onDone }: UndoNoticeProps) {
  useEffect(() => {
    const timer = setTimeout(onDone, UNDO_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [onDone]);
  return (
    <div style={undoNoticeStyle} role="status" data-testid="undo-notice">
      <Codicon name="trash" />
      <span>Short deleted.</span>
      <button type="button" style={linkButtonStyle} onClick={onUndo}>
        Undo
      </button>
    </div>
  );
}
