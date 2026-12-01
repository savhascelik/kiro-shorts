// The one-screen setup. Its Save button is the single consent: only then are
// the hooks of the chosen scope installed (never when that scope already
// records) and the settings written. The narrator check runs Kiro CLI's
// `--version` and `whoami` only, then lists models when signed in, and never
// runs in Restricted Mode.
import * as vscode from "vscode";
import type { HookScope } from "../shared/episode";
import type { Settings } from "../shared/settings";
import { MAX_NARRATOR_MODELS, type NarratorStatus, type RecordingScope } from "../shared/view-state";
import type { CliStatus } from "./narrator/cli-status";
import { installScope, type InstallResult, type RecordingContext } from "./recording-commands";
export const SETUP_DONE_KEY = "kiroShorts.setup.done";
/** When setup was first saved (ms); only stories that end later are narrated automatically. */
export const SETUP_DONE_AT_KEY = "kiroShorts.setup.doneAt";
export interface SetupFlowDeps {
  rc: RecordingContext;
  /** Recording scope from the hook files on disk. */
  scope(): RecordingScope;
  writeSettings(settings: Settings): Promise<void>;
  now(): number;
  detect(): Promise<CliStatus>;
  listModels(status: CliStatus): Promise<string[]>;
  /** Called whenever the narrator status changed. */
  changed(): void;
  install?: (rc: RecordingContext, scope: HookScope) => Promise<InstallResult>;
}
/** True when `recording` already covers `scope`. */
export function records(recording: RecordingScope, scope: HookScope): boolean {
  return recording === "both" || recording === scope;
}
export class SetupFlow {
  setupError: string | null = null;
  narrator: NarratorStatus = { cli: "unchecked", version: null, models: [] };
  private checking: Promise<void> | null = null;
  constructor(private readonly deps: SetupFlowDeps) {}
  /** True once setup was saved. */
  done(): boolean {
    return this.deps.rc.context.globalState.get(SETUP_DONE_KEY) === true;
  }
  doneAt(): number | null {
    const at = this.deps.rc.context.globalState.get(SETUP_DONE_AT_KEY);
    return typeof at === "number" && Number.isFinite(at) ? at : null;
  }
  /**
   * Installs `scope` when given and not recording yet, writes the settings and
   * marks setup done. A failed install keeps setup open with its message.
   */
  async saveSetup(settings: Settings, scope: HookScope | null): Promise<void> {
    this.setupError = null;
    if (scope !== null && !records(this.deps.scope(), scope)) {
      const result = await (this.deps.install ?? installScope)(this.deps.rc, scope);
      if (!result.ok) this.setupError = result.message;
    }
    await this.deps.writeSettings(settings);
    if (this.setupError !== null || this.done()) return;
    const state = this.deps.rc.context.globalState;
    await state.update(SETUP_DONE_KEY, true);
    if (this.doneAt() === null) await state.update(SETUP_DONE_AT_KEY, this.deps.now());
  }
  /** Re-checks Kiro CLI; concurrent calls share one check. */
  checkNarrator(): Promise<void> {
    if (!vscode.workspace.isTrusted) return Promise.resolve();
    this.checking ??= this.check().finally(() => {
      this.checking = null;
    });
    return this.checking;
  }
  private async check(): Promise<void> {
    this.narrator = { ...this.narrator, cli: "checking" };
    this.deps.changed();
    let status: CliStatus;
    try {
      status = await this.deps.detect();
    } catch {
      status = { cli: "missing", version: null, path: null };
    }
    let models: string[] = [];
    if (status.cli === "ready") {
      models = (await this.deps.listModels(status).catch(() => [])).slice(0, MAX_NARRATOR_MODELS);
    }
    this.narrator = { cli: status.cli, version: status.version, models };
    this.deps.changed();
  }
}
