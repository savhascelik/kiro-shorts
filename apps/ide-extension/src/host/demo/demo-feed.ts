// Puts Demo mode and the neural voice in front of the story feed: while the
// mode is on the feed lists the demo cards and opens demo shorts, otherwise
// everything is the user's own feed. Audio requests go to the demo pack for
// demo stories and to the neural voice for the user's own shorts. Actions that
// would write to the user's own files (star, delete, watched, Kiro chat) are
// ignored for demo stories.
import type { StoryFeed } from "../reels-controller";
import type { ViewActions } from "../view-messages";
import type { DemoMode } from "./demo-mode";
export interface AudioPort {
  request(storyId: string): Promise<void>;
}
export function demoFeed(base: StoryFeed, demo: DemoMode, neural: AudioPort, packMissing: () => void): StoryFeed {
  return {
    loaded: () => demo.active() || base.loaded(),
    cards: () => (demo.active() ? demo.cards() : base.cards()),
    root: (id) => (demo.has(id) ? undefined : base.root(id)),
    open: (id) => (demo.has(id) ? demo.open(id) : base.open(id)),
    make: (id) => (demo.has(id) ? Promise.resolve() : base.make(id)),
    audio: (id) => (demo.has(id) ? demo.audio(id) : neural.request(id)),
    setDemo: async (on) => {
      if (!on) return demo.exit();
      if (!demo.enter()) packMissing();
    },
    onChange: (listener) => {
      const own = base.onChange(listener);
      const mode = demo.onChange(listener);
      return { dispose: () => (own.dispose(), mode.dispose()) };
    },
    onReady: (listener) => base.onReady(listener),
  };
}
/** `actions` with the ones that write user files ignored for demo stories. */
export function guardDemoActions(actions: ViewActions, demo: DemoMode): ViewActions {
  const skip = (id: string): boolean => demo.has(id);
  return {
    ...actions,
    markWatched: (id) => (skip(id) ? undefined : actions.markWatched(id)),
    narrateInChat: (id) => (skip(id) ? Promise.resolve() : actions.narrateInChat(id)),
    star: (id, on) => (skip(id) ? Promise.resolve() : actions.star(id, on)),
    deleteShort: (id) => (skip(id) ? Promise.resolve() : actions.deleteShort(id)),
    undoDelete: (id) => (skip(id) ? Promise.resolve() : actions.undoDelete(id)),
  };
}
