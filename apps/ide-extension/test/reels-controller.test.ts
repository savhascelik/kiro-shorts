// ReelsController with a fake view, a fake episode source and a fake status
// bar; setup writes into a temp home only.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExtensionContext } from "vscode";
import { globalTarget } from "../src/hooks/install-target";
import { checkNode } from "../src/host/node-check";
import { ONBOARDING_DISMISSED_KEY, ReelsController } from "../src/host/reels-controller";
import { buildEpisode, type Episode } from "../src/shared/episode";
import type { HostMessage, WebviewMessage } from "../src/shared/messages";
import type { RecordingScope } from "../src/shared/view-state";
import { EventEmitter, Uri, resetStub, workspace } from "./vscode-stub";

vi.mock("../src/host/node-check", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/host/node-check")>()),
  checkNode: vi.fn(),
}));

class FakeMemento {
  readonly values = new Map<string, unknown>();
  get(key: string): unknown {
    return this.values.get(key);
  }
  async update(key: string, value: unknown): Promise<void> {
    this.values.set(key, value);
  }
}

let base: string;
let home: string;
let posts: HostMessage[];
let statuses: [RecordingScope, number][];
let globalState: FakeMemento;
let controller: ReelsController;
const messages = new EventEmitter<WebviewMessage>();
const visibility = new EventEmitter<boolean>();
const newEpisodes = new EventEmitter<Episode>();
const view = { isVisible: false, post: async (m: HostMessage) => (posts.push(m), true) };
const episodes: Episode[] = [];

const lastState = () => posts.filter((m) => m.type === "state").at(-1);
const send = async (message: WebviewMessage): Promise<void> => {
  messages.fire(message);
  await new Promise((resolve) => setTimeout(resolve, 10));
};

beforeEach(() => {
  resetStub();
  vi.mocked(checkNode).mockResolvedValue({ ok: true, version: "v20.19.0" });
  base = mkdtempSync(join(tmpdir(), "ks-ctrl-"));
  home = join(base, "home");
  const extension = join(base, "extension");
  mkdirSync(join(extension, "dist", "recorder"), { recursive: true });
  writeFileSync(join(extension, "dist", "recorder", "recorder.mjs"), "process.exit(0);\n");
  mkdirSync(join(base, "work"));
  workspace.workspaceFolders = [{ uri: Uri.file(join(base, "work")), name: "ws", index: 0 }];
  posts = [];
  statuses = [];
  episodes.length = 0;
  view.isVisible = false;
  globalState = new FakeMemento();
  const context = { globalState, extensionUri: Uri.file(extension) } as unknown as ExtensionContext;
  controller = new ReelsController(
    { context, homeDir: home },
    {
      get isVisible() {
        return view.isVisible;
      },
      post: view.post,
      onMessage: messages.event,
      onVisibilityChange: visibility.event,
    },
    { episodes: () => episodes, onEpisode: newEpisodes.event },
    { update: (scope, unseen) => statuses.push([scope, unseen]) },
  );
});
afterEach(() => {
  controller.dispose();
  rmSync(base, { recursive: true, force: true });
});

describe("ReelsController", () => {
  it("answers ready with the state and the episodes", async () => {
    episodes.push(buildEpisode([], { at: 100, scope: "workspace", sessionId: "s1" }, 150, [], null));
    await send({ type: "ready" });
    expect(posts.map((m) => m.type)).toEqual(["state", "episodes"]);
    const state = lastState();
    expect(state?.type === "state" ? state.state : null).toMatchObject({
      recording: "off",
      onboarding: "full",
      canRecordWorkspace: true,
      setupError: null,
      paths: { globalHook: globalTarget(home).hookPath, streamDir: globalTarget(home).streamDir },
    });
  });

  it("installs the scope the card asked for and hides the onboarding", async () => {
    await send({ type: "setup", scope: "global" });
    expect(existsSync(globalTarget(home).hookPath)).toBe(true);
    const state = lastState();
    expect(state?.type === "state" ? [state.state.recording, state.state.onboarding] : null).toEqual([
      "global",
      "hidden",
    ]);
    expect(statuses.at(-1)).toEqual(["global", 0]);
  });

  it("reports a failed setup in the state", async () => {
    workspace.isTrusted = false;
    await send({ type: "setup", scope: "global" });
    const state = lastState();
    expect(state?.type === "state" ? state.state.setupError : null).toContain("Restricted Mode");
    expect(existsSync(join(home, ".kiro"))).toBe(false);
  });

  it("remembers a dismissed card and shows the compact row", async () => {
    await send({ type: "dismissOnboarding" });
    expect(globalState.get(ONBOARDING_DISMISSED_KEY)).toBe(true);
    const state = lastState();
    expect(state?.type === "state" ? state.state.onboarding : null).toBe("compact");
  });

  it("counts episodes while the view is hidden and resets when it is shown", async () => {
    const episode = buildEpisode([], { at: 200, scope: "workspace", sessionId: "s2" }, 250, [], null);
    newEpisodes.fire(episode);
    newEpisodes.fire(episode);
    expect(statuses.at(-1)).toEqual(["off", 2]);
    visibility.fire(true);
    expect(statuses.at(-1)).toEqual(["off", 0]);
    view.isVisible = true;
    newEpisodes.fire(episode);
    expect(statuses.at(-1)).toEqual(["off", 0]);
    expect(posts.filter((m) => m.type === "episodes")).toHaveLength(3);
  });
});
