/**
 * Line splitting shared by `parseUnifiedDiff` and `parseGitLog`
 * (Requirement 7.1), so both Diff_Parser functions normalize identically.
 *
 * CRLF is converted to LF. Every run of `\r` before a line break or at the
 * end of the text is removed with it, so no line ends in `\r`: a single-pass
 * CRLF → LF would turn `x\r\r\n` into the line `x\r`, which the LF-only
 * printer cannot reproduce (Requirement 9.3). Never throws.
 */
export function splitDiffLines(text: string): string[] {
  return text.replace(/\r+(?=\n|$)/g, "").split("\n");
}
