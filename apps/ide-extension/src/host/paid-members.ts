// Which episodes an AI run was already paid (or attempted) for, so a story
// that only lost or regrouped members is never narrated twice (decision 6).
// Loaded from the short store on first use. Pure, no vscode.
import type { FallbackReason, Storyboard } from "../shared/storyboard";
/** Reasons that mean an AI run was attempted (or refused) for these members. */
const ATTEMPTED: readonly FallbackReason[] = ["cli-missing", "signed-out", "timeout", "failed", "invalid-output", "lm-missing"];
/** An AI run was made (or attempted) for the board's members. */
export const isPaid = (board: Storyboard): boolean => board.source === "ai" || ATTEMPTED.includes(board.fallbackReason ?? "no-ai");
export class PaidMembers {
  private paid: Set<string> | null = null;
  /** `all` lists every stored storyboard; it is read once, on first use. */
  constructor(private readonly all: () => readonly Storyboard[]) {}
  /** Records the members of `board` when it was paid for. */
  mark(board: Storyboard): void {
    if (!isPaid(board)) return;
    const paid = this.ids();
    for (const id of board.memberIds) paid.add(id);
  }
  /** Every one of `memberIds` was in a story whose short was already paid for. */
  covers(memberIds: readonly string[]): boolean {
    const paid = this.ids();
    return memberIds.length > 0 && memberIds.every((id) => paid.has(id));
  }
  private ids(): Set<string> {
    if (this.paid === null) {
      this.paid = new Set();
      for (const board of this.all()) this.mark(board);
    }
    return this.paid;
  }
}
