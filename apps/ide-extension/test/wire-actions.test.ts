// The one-player relay of the view actions with fake surfaces.
import { describe, expect, it } from "vitest";
import type { MarkStore } from "../src/host/channel/mark-store";
import type { ShortDeletion } from "../src/host/channel/short-deletion";
import type { HostMessage } from "../src/shared/messages";
import { createViewActions } from "../src/host/wire-actions";
function surface(isVisible: boolean) {
  const posted: HostMessage[] = [];
  return { posted, isVisible, post: async (message: HostMessage) => posted.push(message) };
}
function actionsFor(viewVisible: boolean, panelVisible: boolean) {
  const view = surface(viewVisible);
  const panel = surface(panelVisible);
  const actions = createViewActions({
    view,
    panel,
    watched: {} as MarkStore,
    starred: {} as MarkStore,
    deletion: {} as ShortDeletion,
    channel: () => ({ postEntries: async () => undefined }),
    chat: () => ({ narrateInChat: async () => undefined }),
    now: () => 0,
  });
  return { actions, view, panel };
}
describe("playing", () => {
  it("pauses the other surface when a visible surface starts a short", () => {
    const { actions, view, panel } = actionsFor(true, true);
    actions.playing("feed");
    expect([view.posted, panel.posted]).toEqual([[], [{ type: "pause" }]]);
    actions.playing("channel");
    expect(view.posted).toEqual([{ type: "pause" }]);
  });
  it("pauses the hidden sender instead of the player the user watches", () => {
    const { actions, view, panel } = actionsFor(false, true);
    actions.playing("feed");
    expect([view.posted, panel.posted]).toEqual([[{ type: "pause" }], []]);
  });
});
