/**
 * PEM private key block redaction and fail-closed detection
 * (Requirements 5.1, 5.2, 5.3).
 *
 * Each PEM_Block, from the first character of a PEM_Begin_Marker through the
 * last character of the first PEM_End_Marker after it, is replaced by one
 * Redaction_Mask. Text before the begin marker and after the end marker,
 * including on the same lines, is kept. Begin markers inside a block are
 * part of that block.
 *
 * If any begin marker has no end marker after it (an Unterminated_PEM_Block)
 * the step fails and returns no text at all, so the caller can exclude the
 * whole Content_Segment.
 *
 * `PUBLIC KEY` and `CERTIFICATE` blocks never match the marker patterns and
 * stay unchanged. The mask contains `[` and `]`, which the marker label class
 * rejects, so no new marker can form across a mask: re-running the step on
 * its output is a no-op.
 */
import {
  PEM_BEGIN_RE,
  PEM_END_RE,
  REDACTION_MASK,
  UNTERMINATED_PEM_BLOCK,
} from "./patterns.js";

/** Result of the PEM step; structurally a `RedactionResult`. */
export type PemRedactionResult =
  | { ok: true; text: string }
  | { ok: false; reason: typeof UNTERMINATED_PEM_BLOCK };

/** Replaces every PEM_Block in `text`, failing closed when one is unterminated. */
export function redactPemBlocks(text: string): PemRedactionResult {
  const begin = PEM_BEGIN_RE;
  const end = PEM_END_RE;
  let out = "";
  let copied = 0;
  let failed = false;
  for (;;) {
    begin.lastIndex = copied;
    const b = begin.exec(text);
    if (b === null) break;
    end.lastIndex = b.index + b[0].length;
    const e = end.exec(text);
    if (e === null) {
      failed = true;
      break;
    }
    out += text.slice(copied, b.index) + REDACTION_MASK;
    copied = e.index + e[0].length;
  }
  begin.lastIndex = 0;
  end.lastIndex = 0;
  if (failed) return { ok: false, reason: UNTERMINATED_PEM_BLOCK };
  return { ok: true, text: copied === 0 ? text : out + text.slice(copied) };
}
