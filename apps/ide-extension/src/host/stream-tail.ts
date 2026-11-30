// Reads stream files incrementally: one byte offset per file, and only
// complete lines (ending in "\n") are parsed, so a line the recorder is still
// appending is read on the next call. Never throws.
import { closeSync, fstatSync, openSync, readSync, statSync } from "node:fs";
import { parseStreamEvent, type StreamEvent } from "../shared/stream";
const NEWLINE = 0x0a;
export class StreamTail {
  private readonly offsets = new Map<string, number>();
  /** New complete events of `path` since the last read. */
  read(path: string): StreamEvent[] {
    let fd: number | undefined;
    try {
      fd = openSync(path, "r");
      const size = fstatSync(fd).size;
      let offset = this.offsets.get(path) ?? 0;
      // A shorter file was replaced or truncated: start over.
      if (size < offset) offset = 0;
      if (size === offset) return [];
      const buffer = Buffer.alloc(size - offset);
      const read = readSync(fd, buffer, 0, buffer.length, offset);
      const end = buffer.subarray(0, read).lastIndexOf(NEWLINE);
      if (end < 0) return [];
      this.offsets.set(path, offset + end + 1);
      return buffer
        .subarray(0, end)
        .toString("utf8")
        .split("\n")
        .map((line) => parseStreamEvent(line))
        .filter((event): event is StreamEvent => event !== null);
    } catch {
      return [];
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
  }
  /** Marks everything currently in `path` as read. */
  skip(path: string): void {
    try {
      this.offsets.set(path, statSync(path).size);
    } catch {
      // Missing file: the next read starts at 0.
    }
  }
}
