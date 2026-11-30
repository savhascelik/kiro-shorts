import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { StreamTail } from "../src/host/stream-tail";
import type { StreamEvent } from "../src/shared/stream";

let dir: string;
let file: string;
const event = (at: number, extra: Partial<StreamEvent> = {}): StreamEvent => ({
  v: 1,
  at,
  trigger: "PostToolUse",
  sessionId: "s1",
  cwd: "/work/proj",
  ...extra,
});
const line = (e: StreamEvent): string => `${JSON.stringify(e)}\n`;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ks-tail-"));
  file = join(dir, "s1.jsonl");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("StreamTail", () => {
  it("reads only new complete lines", () => {
    const tail = new StreamTail();
    writeFileSync(file, line(event(1)) + line(event(2)));
    expect(tail.read(file).map((e) => e.at)).toEqual([1, 2]);
    expect(tail.read(file)).toEqual([]);
    appendFileSync(file, line(event(3)));
    expect(tail.read(file).map((e) => e.at)).toEqual([3]);
  });

  it("keeps a partially written last line for the next read", () => {
    const tail = new StreamTail();
    const whole = line(event(4, { prompt: "héllo wörld" }));
    const cut = Buffer.byteLength(whole.slice(0, 20));
    writeFileSync(file, line(event(1)) + whole.slice(0, 20));
    expect(tail.read(file).map((e) => e.at)).toEqual([1]);
    expect(tail.read(file)).toEqual([]);
    appendFileSync(file, Buffer.from(whole).subarray(cut));
    expect(tail.read(file)).toEqual([event(4, { prompt: "héllo wörld" })]);
  });

  it("skips invalid lines and starts over when the file shrinks", () => {
    const tail = new StreamTail();
    writeFileSync(file, `not json\n${line(event(1))}{"v":2}\n`);
    expect(tail.read(file).map((e) => e.at)).toEqual([1]);
    writeFileSync(file, line(event(9)));
    expect(tail.read(file).map((e) => e.at)).toEqual([9]);
  });

  it("skip() marks the current content as read; a missing file reads nothing", () => {
    const tail = new StreamTail();
    writeFileSync(file, line(event(1)));
    tail.skip(file);
    appendFileSync(file, line(event(2)));
    expect(tail.read(file).map((e) => e.at)).toEqual([2]);
    expect(tail.read(join(dir, "missing.jsonl"))).toEqual([]);
  });
});
