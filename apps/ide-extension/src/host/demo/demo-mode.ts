// Demo mode: the feed and the channel show the bundled demo shorts, with
// their pre-generated neural audio, instead of the user's own. It needs no
// Kiro CLI, no credits and no model download, and it never writes to the
// user's short cache, starred, hidden or watched files: those actions are
// ignored for demo stories. The mode lasts until it is left or the window
// closes. No vscode import.
import type { ChannelEntry } from "../../shared/channel";
import { MAX_CHANNEL_ENTRIES } from "../../shared/channel";
import type { HostMessage } from "../../shared/messages";
import type { StoryCard } from "../../shared/story";
import type { Short } from "../../shared/storyboard";
import { buildChannelEntries } from "../channel/channel-entries";
import { cardScriptFacts, postedScript } from "../narrator/scene-scripts";
import { loadDemoPack, type DemoShort } from "./demo-pack";
/** Folder name shown on the channel card of a demo short. */
export const DEMO_FOLDER = "Demo";
type Listener = () => void;
export class DemoMode {
  private shorts: DemoShort[] | null = null;
  private on = false;
  private readonly listeners = new Set<Listener>();
  constructor(
    /** Folder of the demo pack in this install. */
    private readonly packDir: string,
    private readonly post: (message: HostMessage) => Promise<unknown>,
  ) {}
  active(): boolean {
    return this.on;
  }
  /** True when `id` is a story of the demo pack while the mode is on. */
  has(id: string): boolean {
    return this.on && (this.shorts ?? []).some((short) => short.record.card.id === id);
  }
  /** Turns the mode on; false (and nothing changes) when the pack is missing or empty. */
  enter(): boolean {
    const shorts = loadDemoPack(this.packDir);
    if (shorts === null) return false;
    this.shorts = shorts;
    this.on = true;
    this.emit();
    return true;
  }
  exit(): void {
    if (!this.on) return;
    this.on = false;
    this.emit();
  }
  /** The demo cards, newest first. */
  cards(): StoryCard[] {
    return [...(this.shorts ?? [])].map((short) => short.record.card).sort((a, b) => b.endedAt - a.endedAt);
  }
  /** The channel entries of the demo shorts: marked with the Demo folder, none of them local. */
  entries(): ChannelEntry[] {
    const records = (this.shorts ?? []).map((short) => short.record);
    const entries = buildChannelEntries({
      live: [],
      snapshots: records,
      watched: new Set(),
      hidden: new Set(),
      hereKeys: new Set(),
      animated: true,
      max: MAX_CHANNEL_ENTRIES,
    });
    return entries.map((entry) => ({ ...entry, folder: DEMO_FOLDER, here: true, local: false }));
  }
  /** Posts the demo short of `id`. */
  async open(id: string): Promise<void> {
    const record = this.find(id)?.record;
    if (record === undefined) return;
    const script = postedScript(record.storyboard, record.script, cardScriptFacts(record.card), true);
    const short: Short = { storyboard: record.storyboard, scene: record.scene, file: record.file, script };
    await this.post({ type: "short", storyId: id, short, writing: false });
  }
  /** Posts the pre-generated audio of the demo short of `id` (null when it has none). */
  async audio(id: string): Promise<void> {
    await this.post({ type: "audio", storyId: id, audio: this.find(id)?.audio ?? null });
  }
  /** Calls `listener` when the mode is turned on or off. */
  onChange(listener: Listener): { dispose(): void } {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  }
  private find(id: string): DemoShort | undefined {
    return this.on ? this.shorts?.find((short) => short.record.card.id === id) : undefined;
  }
  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
