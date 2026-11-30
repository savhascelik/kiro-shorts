import { describe, expect, it } from "vitest";
import { redactEpisodeForUi } from "../src/host/redact-episode";
import type { Episode } from "../src/shared/episode";
import type { HostMessage } from "../src/shared/messages";
const TOKEN = `ghp_${"a1B2c3D4e5".repeat(4)}`;
const PEM_START = "-----BEGIN RSA PRIVATE KEY-----";
function episode(overrides: Partial<Episode> = {}): Episode {
  return {
    v: 1,
    id: "100-s1",
    sessionId: "s1",
    scope: "workspace",
    synthetic: false,
    startedAt: 50,
    stoppedAt: 100,
    writtenAt: 120,
    prompt: "set API_KEY=abc123 and push",
    tools: [{ name: "fsWrite", count: 1 }],
    files: [`notes/${TOKEN}.md`, "src/a.ts"],
    treeStart: null,
    treeEnd: null,
    changes: [
      { status: "A", path: `notes/${TOKEN}.md` },
      { status: "M", path: "src/a.ts" },
    ],
    eventCount: 2,
    ...overrides,
  };
}
/** The message the watcher would post, serialized as postMessage would carry it. */
function wire(input: Episode): string {
  const message: HostMessage = { type: "episode", episode: redactEpisodeForUi(input), hostReceivedAt: 1, via: "fs-watch" };
  return JSON.stringify(message);
}
describe("redactEpisodeForUi", () => {
  it("masks a secret in the prompt", () => {
    const out = redactEpisodeForUi(episode());
    expect(out.prompt).toContain("[REDACTED]");
    expect(out.prompt).not.toContain("abc123");
  });
  it("masks a secret in file and change paths", () => {
    const out = redactEpisodeForUi(episode());
    expect(out.files).toHaveLength(2);
    expect(out.files[0]).toContain("[REDACTED]");
    expect(out.changes.map((change) => change.status)).toEqual(["A", "M"]);
    expect(out.changes[0]?.path).toContain("[REDACTED]");
    expect(out.changes[1]?.path).toBe("src/a.ts");
  });
  it("never lets a secret reach the webview message", () => {
    const text = wire(episode());
    expect(text).not.toContain("abc123");
    expect(text).not.toContain(TOKEN);
  });
  it("fails closed: an unterminated PEM block drops the prompt or the path", () => {
    const out = redactEpisodeForUi(
      episode({ prompt: `${PEM_START}\nMIIEow`, files: [`a/${PEM_START}`], changes: [{ status: "A", path: PEM_START }] }),
    );
    expect(out.prompt).toBeNull();
    expect(out.files).toEqual([]);
    expect(out.changes).toEqual([]);
  });
  it("keeps a null prompt null and does not mutate the input", () => {
    const input = episode();
    const snapshot = structuredClone(input);
    const out = redactEpisodeForUi(input);
    expect(input).toEqual(snapshot);
    expect(out).not.toBe(input);
    expect(out.files).not.toBe(input.files);
    expect(out.tools).not.toBe(input.tools);
    expect(redactEpisodeForUi(episode({ prompt: null })).prompt).toBeNull();
  });
});
