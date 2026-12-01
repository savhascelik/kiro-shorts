// Which shorts were watched to their end, in `<dir>/watched.json`
// (`MarkStore` format). The newest MAX_WATCHED ids are kept.
import { MarkStore } from "./mark-store";
/** Most watched ids kept; the oldest marks go first. */
export const MAX_WATCHED = 300;
export class WatchedStore extends MarkStore {
  constructor(dir: string) {
    super(dir, "watched.json", MAX_WATCHED);
  }
}
