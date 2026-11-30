/**
 * Hunk redaction for the Redaction_Pipeline (Requirements 20.2–20.5).
 *
 * Algorithm, per Hunk:
 *
 * 1. The heading is redacted with the File_Diff path. A failure fails the
 *    Hunk (and so the whole File_Diff) with the Secret_Redactor reason.
 * 2. The Old_Side (`context` + `delete`) and New_Side (`context` + `add`)
 *    Hunk_Line texts are each joined with `\n` and redacted as one text with
 *    the File_Diff path (Requirement 20.2), so Env_File rules and PEM_Blocks
 *    that cross lines are seen exactly as the Secret_Redactor sees them.
 *    The old side is processed before the new side; the first failure wins.
 * 3. Mapping back to lines. Every rule except PEM is line-local and never
 *    adds or removes a line break (Requirement 6.4), so the only change in
 *    line structure is a PEM_Block collapsing the lines from its begin marker
 *    through its end marker into one line. The PEM_Blocks of the side text
 *    are located with the same scan as `redact/pem.ts`; blocks that share a
 *    line are merged into one line group. Output lines are then assigned to
 *    original lines in order: one output line per ungrouped line and one per
 *    group.
 * 4. A multi-line group whose lines are not all of one kind fails the Hunk
 *    with `pem-block-spans-line-kinds` (Requirement 20.4). PEM_Blocks are
 *    located in the side texts, so on the Old_Side "different kinds" means
 *    `context` + `delete`, and on the New_Side `context` + `add`. A block whose
 *    end marker is only on the other side is an Unterminated_PEM_Block in its
 *    side text, and fails with `unterminated-pem-block` (Requirement 20.5).
 * 5. A single-kind group becomes one Hunk_Line of that kind, placed at the
 *    position of the group's first line, carrying the redacted text and the
 *    `noNewlineAtEof` flag of the group's last line (Requirement 20.3).
 *    Changed_Lines of the other side that sat between the group's lines in
 *    hunk order stay where they were.
 * 6. Context lines appear on both sides. Because non-PEM rules are line-local
 *    and context text is identical on both sides, a context line redacts to
 *    the same text on both sides unless the PEM_Block extents differ between
 *    the sides, which only happens when a block crosses Changed_Lines of one
 *    side. The pipeline checks this defensively: a context line whose old and
 *    new mapping differ (text or group members) fails with
 *    `pem-block-spans-line-kinds`.
 * 7. `oldStart`/`newStart` are kept. `oldCount`/`newCount` are reduced by the
 *    number of Hunk_Lines removed on that side by collapsing, so a Hunk whose
 *    header counts matched its sides still matches them after redaction.
 *    Line numbers after a collapsed block shift accordingly.
 *
 * A Hunk_Line text containing `\n` cannot be mapped back one-to-one; such a
 * Hunk fails closed with `hunk-line-mapping-failed`. The Diff_Parser never
 * produces one. Never throws.
 */
import { PEM_BEGIN_SOURCE, PEM_END_SOURCE } from "./patterns.js";
import { redactSecrets } from "./redact-secrets.js";
import type { Hunk, HunkLine, LineKind } from "../diff/types.js";

/** Exclusion reason for a PEM_Block across Hunk_Lines of different kinds. */
export const PEM_BLOCK_SPANS_LINE_KINDS = "pem-block-spans-line-kinds" as const;

/** Exclusion reason for a Hunk whose redacted lines cannot be mapped back. */
export const HUNK_LINE_MAPPING_FAILED = "hunk-line-mapping-failed" as const;

/** Result of redacting one Hunk. */
export type HunkRedaction =
  | { ok: true; hunk: Hunk }
  | { ok: false; reason: string };

/** Module-local instances, so no `lastIndex` state is shared with `pem.ts`. */
const BEGIN_RE = new RegExp(PEM_BEGIN_SOURCE, "g");
const END_RE = new RegExp(PEM_END_SOURCE, "g");

/** Inclusive range of side-line indices collapsed into one output line. */
interface LineGroup {
  first: number;
  last: number;
}

/** One output line of a side: its redacted text and the hunk lines it covers. */
interface SideEntry {
  members: number[];
  text: string;
}

type SideResult =
  | { ok: true; byLine: Map<number, SideEntry> }
  | { ok: false; reason: string };

/**
 * Multi-line groups of `texts` (joined with `\n` into `text`) covered by
 * PEM_Blocks, using the same scan as `redactPemBlocks`. Blocks that share a
 * line are merged.
 */
function pemLineGroups(text: string, texts: string[]): LineGroup[] {
  const groups: LineGroup[] = [];
  let line = 0;
  let lineEnd = texts[0]?.length ?? 0;
  const lineAt = (offset: number): number => {
    while (offset > lineEnd && line < texts.length - 1) {
      line++;
      lineEnd += 1 + (texts[line]?.length ?? 0);
    }
    return line;
  };
  let pos = 0;
  for (;;) {
    BEGIN_RE.lastIndex = pos;
    const b = BEGIN_RE.exec(text);
    if (b === null) break;
    END_RE.lastIndex = b.index + b[0].length;
    const e = END_RE.exec(text);
    if (e === null) break; // unreachable: redactSecrets already succeeded
    pos = e.index + e[0].length;
    const first = lineAt(b.index);
    const last = lineAt(pos - 1);
    const prev = groups[groups.length - 1];
    if (prev !== undefined && prev.last >= first) {
      prev.last = Math.max(prev.last, last);
    } else if (last > first) {
      groups.push({ first, last });
    }
  }
  BEGIN_RE.lastIndex = 0;
  END_RE.lastIndex = 0;
  return groups;
}

/** True when every member line has the same kind. */
function sameKind(lines: HunkLine[], members: number[]): boolean {
  const kind = lines[members[0] ?? 0]?.kind;
  return members.every((m) => lines[m]?.kind === kind);
}

/** Redacts one side (the hunk-line indices `side`) and maps it back to lines. */
function redactSide(lines: HunkLine[], side: number[], path: string): SideResult {
  const byLine = new Map<number, SideEntry>();
  if (side.length === 0) return { ok: true, byLine };
  const texts = side.map((i) => lines[i]?.text ?? "");
  const joined = texts.join("\n");
  const red = redactSecrets(joined, { path });
  if (!red.ok) return { ok: false, reason: red.reason };
  const groups = pemLineGroups(joined, texts);
  const outLines = red.text.split("\n");
  let out = 0;
  let g = 0;
  for (let k = 0; k < side.length; out++) {
    const group = groups[g];
    let last = k;
    if (group !== undefined && group.first === k) {
      last = group.last;
      g++;
    }
    const members = side.slice(k, last + 1);
    if (!sameKind(lines, members)) {
      return { ok: false, reason: PEM_BLOCK_SPANS_LINE_KINDS };
    }
    const text = outLines[out];
    if (text === undefined) return { ok: false, reason: HUNK_LINE_MAPPING_FAILED };
    const entry: SideEntry = { members, text };
    for (const m of members) byLine.set(m, entry);
    k = last + 1;
  }
  if (out !== outLines.length) return { ok: false, reason: HUNK_LINE_MAPPING_FAILED };
  return { ok: true, byLine };
}

/** True when both entries cover the same hunk lines with the same text. */
function sameEntry(a: SideEntry, b: SideEntry): boolean {
  return (
    a.text === b.text &&
    a.members.length === b.members.length &&
    a.members.every((m, i) => b.members[i] === m)
  );
}

/** Builds the output Hunk_Line for an entry, keeping the last member's EOF flag. */
function outputLine(kind: LineKind, entry: SideEntry, lines: HunkLine[]): HunkLine {
  const lastMember = lines[entry.members[entry.members.length - 1] ?? 0];
  const line: HunkLine = { kind, text: entry.text };
  if (lastMember?.noNewlineAtEof === true) line.noNewlineAtEof = true;
  return line;
}

/** Redacts one Hunk's heading and sides with `path` (see module comment). */
export function redactHunk(hunk: Hunk, path: string): HunkRedaction {
  const heading = redactSecrets(hunk.heading, { path });
  if (!heading.ok) return { ok: false, reason: heading.reason };
  const lines = hunk.lines;
  if (lines.some((l) => l.text.includes("\n"))) {
    return { ok: false, reason: HUNK_LINE_MAPPING_FAILED };
  }
  const oldIdx: number[] = [];
  const newIdx: number[] = [];
  lines.forEach((l, i) => {
    if (l.kind !== "add") oldIdx.push(i);
    if (l.kind !== "delete") newIdx.push(i);
  });
  const oldSide = redactSide(lines, oldIdx, path);
  if (!oldSide.ok) return oldSide;
  const newSide = redactSide(lines, newIdx, path);
  if (!newSide.ok) return newSide;

  const out: HunkLine[] = [];
  let removedOld = 0;
  let removedNew = 0;
  for (let i = 0; i < lines.length; i++) {
    const kind = lines[i]?.kind ?? "context";
    const oldE = kind !== "add" ? oldSide.byLine.get(i) : undefined;
    const newE = kind !== "delete" ? newSide.byLine.get(i) : undefined;
    const entry = oldE ?? newE;
    if (entry === undefined) return { ok: false, reason: HUNK_LINE_MAPPING_FAILED };
    if (kind === "context" && (newE === undefined || !sameEntry(entry, newE))) {
      return { ok: false, reason: PEM_BLOCK_SPANS_LINE_KINDS };
    }
    if (entry.members[0] !== i) {
      if (kind !== "add") removedOld++;
      if (kind !== "delete") removedNew++;
      continue;
    }
    out.push(outputLine(kind, entry, lines));
  }
  return {
    ok: true,
    hunk: {
      oldStart: hunk.oldStart,
      oldCount: Math.max(0, hunk.oldCount - removedOld),
      newStart: hunk.newStart,
      newCount: Math.max(0, hunk.newCount - removedNew),
      heading: heading.text,
      lines: out,
    },
  };
}
