/**
 * Deterministic reel id derivation (Requirement 21.9).
 *
 * An id is derived only from the Reel_Kind and input data (commit SHA,
 * Normalized_Path, Hunk index, or spec name):
 *
 * - Commit reels (`commit-magic-move`, `bugfix-story`) and `spec-to-code`
 *   reels use `<kind>-<16 lowercase hex>`, where the hex is a 64-bit FNV-1a
 *   hash of a canonical key. The key is `JSON.stringify([kind, ...parts])`,
 *   so distinct part lists never share a key (no separator ambiguity).
 *   Hashing keeps raw paths and names out of ids: a path is not redacted by
 *   the Redaction_Pipeline, and a Token_Pattern-shaped path segment would
 *   otherwise make the id fail the validator's `unredacted-secret` check.
 *   The `<kind>-<hex>` shape matches no Secret rule (no `=`, `://`,
 *   `Bearer`, or token prefix).
 * - `steering-brain` and `hook-xray` appear at most once per manifest
 *   (Requirements 21.6, 21.7), so their id is the Reel_Kind itself.
 *
 * Two reels can still share a base id when the input repeats (for example
 * the same commit passed twice) or, in theory, on a hash collision.
 * `assignUniqueIds` resolves that deterministically in feed order, so ids
 * are unique within the manifest by construction.
 *
 * Everything here is pure string and BigInt arithmetic; nothing throws.
 */
import type { Reel, ReelKind } from "../schema/types.js";

/** FNV-1a 64-bit offset basis. */
const FNV_OFFSET = 0xcbf29ce484222325n;
/** FNV-1a 64-bit prime. */
const FNV_PRIME = 0x100000001b3n;

/**
 * 64-bit FNV-1a over the UTF-16 code units of `text` (low byte, then high
 * byte of each unit), as 16 lowercase hex digits.
 */
export function fnv1a64Hex(text: string): string {
  let hash = FNV_OFFSET;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    hash = BigInt.asUintN(64, (hash ^ BigInt(unit & 0xff)) * FNV_PRIME);
    hash = BigInt.asUintN(64, (hash ^ BigInt(unit >>> 8)) * FNV_PRIME);
  }
  return hash.toString(16).padStart(16, "0");
}

/** `<kind>-<hash of the canonical key [kind, ...parts]>`. */
function hashedId(kind: ReelKind, parts: readonly (string | number)[]): string {
  return `${kind}-${fnv1a64Hex(JSON.stringify([kind, ...parts]))}`;
}

/**
 * Base id of a commit reel, from the commit SHA, the File_Diff's
 * Normalized_Path, and the Hunk index within that File_Diff.
 */
export function commitReelId(
  kind: "commit-magic-move" | "bugfix-story",
  sha: string,
  path: string,
  hunkIndex: number,
): string {
  return hashedId(kind, [sha, path, hunkIndex]);
}

/** Base id of a `spec-to-code` reel, from the spec name. */
export function specReelId(specName: string): string {
  return hashedId("spec-to-code", [specName]);
}

/** Id of the single `steering-brain` reel. */
export const STEERING_BRAIN_REEL_ID = "steering-brain";

/** Id of the single `hook-xray` reel. */
export const HOOK_XRAY_REEL_ID = "hook-xray";

/**
 * Makes reel ids unique, in feed order. The first reel with a given id keeps
 * it; each later duplicate gets `<id>-<n>` with the smallest `n >= 2` that is
 * neither an input id nor already assigned. Reels with unique ids are
 * returned as-is; duplicates are shallow copies with the new id. The input
 * array is not mutated.
 */
export function assignUniqueIds(reels: readonly Reel[]): Reel[] {
  const inputIds = new Set(reels.map((reel) => reel.id));
  const assigned = new Set<string>();
  return reels.map((reel) => {
    if (!assigned.has(reel.id)) {
      assigned.add(reel.id);
      return reel;
    }
    let n = 2;
    let candidate = `${reel.id}-${n}`;
    while (inputIds.has(candidate) || assigned.has(candidate)) {
      n++;
      candidate = `${reel.id}-${n}`;
    }
    assigned.add(candidate);
    return { ...reel, id: candidate };
  });
}
