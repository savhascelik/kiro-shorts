// Synthetic v2 short records for the store, shorts and channel tests.
import type { StoredFolder, StoredShort } from "../../src/shared/stored-short";
import type { Storyboard } from "../../src/shared/storyboard";
import { CARD } from "../webview/story-fixtures";
export const FOLDER: StoredFolder = { key: "0123456789abcdef", name: "work" };
export const OTHER_FOLDER: StoredFolder = { key: "fedcba9876543210", name: "other-repo" };
/** A v2 record of `board` with a card of the same story. */
export function recordOf(board: Storyboard, extra: Partial<StoredShort> = {}): StoredShort {
  return {
    v: 2,
    storyboard: board,
    card: { ...CARD, id: board.storyId },
    scene: null,
    file: null,
    folder: FOLDER,
    savedAt: 1000,
    script: null,
    ...extra,
  };
}
