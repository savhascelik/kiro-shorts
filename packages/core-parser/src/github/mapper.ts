/**
 * GitHub_Mapper payload functions (Requirements 19.2–19.8).
 *
 * Split by payload kind to keep each file under the line limit:
 * `map-commit.ts` (single commit) and `map-tree-contents.ts` (recursive tree
 * and file contents). Shared safe readers live in `payload.ts`.
 */

export { mapCommitPayload } from "./map-commit.js";
export type { CommitMapFailure, CommitMapResult } from "./map-commit.js";
export { mapContentsPayload, mapTreePayload } from "./map-tree-contents.js";
export type { ContentsMapResult, TreeMapResult } from "./map-tree-contents.js";
