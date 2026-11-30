/**
 * Hook file parsing for `.kiro/hooks/<file>.json` (Requirement 16).
 *
 * A hook file is JSON of the shape
 * `{ version, hooks: [{ name, trigger, matcher?, action: { type, command? | prompt? } }] }`.
 * Parsing never throws: invalid JSON or a missing `hooks` array yields an
 * `invalid-hook-file` issue (Requirement 16.3), and a malformed entry is
 * skipped with an `invalid-hook-entry` issue (Requirement 16.4).
 *
 * The caller passes content that is already path-normalized, LF-normalized,
 * and redacted, and sorts records across files by path.
 */

import type { ParseIssue } from "../util/result.js";
import type { HookRecord, KiroFile } from "./types.js";

/** The 14 hook triggers Kiro knows about (Requirement 16.5). */
export const KNOWN_HOOK_TRIGGERS: readonly string[] = [
  "PreToolUse",
  "PermissionRequest",
  "PostToolUse",
  "SessionStart",
  "Stop",
  "SubagentStop",
  "UserPromptSubmit",
  "PreTaskExec",
  "PostTaskExec",
  "PreCompact",
  "PostCompact",
  "PostFileCreate",
  "PostFileSave",
  "PostFileDelete",
];

/** Records and issues produced by one hook file. */
export interface HookFileResult {
  /** One record per valid entry, in entry-index order. */
  hooks: HookRecord[];
  issues: ParseIssue[];
}

/** Whether `trigger` is one of the 14 known hook triggers (Requirement 16.5). */
export function isKnownTrigger(trigger: string): boolean {
  return KNOWN_HOOK_TRIGGERS.includes(trigger);
}

/** A non-null, non-array JSON object. */
type JsonObject = Record<string, unknown>;

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Read an own property only, so inherited `Object.prototype` members never leak in. */
function own(obj: JsonObject, key: string): unknown {
  return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}

/** Read an own property when it is a string. */
function ownString(obj: JsonObject, key: string): string | undefined {
  const value = own(obj, key);
  return typeof value === "string" ? value : undefined;
}

/** Parse JSON text without throwing; `ok: false` on any syntax error. */
function safeJsonParse(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}

function fileIssue(path: string, message: string): ParseIssue {
  return { code: "invalid-hook-file", message, path };
}

function entryIssue(path: string, entryIndex: number, reason: string): ParseIssue {
  return {
    code: "invalid-hook-entry",
    message: `Hook entry ${entryIndex} ${reason}; entry skipped.`,
    path,
  };
}

/**
 * Convert one hook entry to a record, or return the reason it is invalid.
 * An entry needs a string `name`, a string `trigger`, and an `action`
 * whose `type` is `command` or `agent` (Requirement 16.4).
 */
function parseEntry(
  path: string,
  entryIndex: number,
  entry: unknown,
): HookRecord | string {
  if (!isJsonObject(entry)) {
    return "is not an object";
  }
  const name = ownString(entry, "name");
  if (name === undefined) {
    return "lacks a string name";
  }
  const trigger = ownString(entry, "trigger");
  if (trigger === undefined) {
    return "lacks a string trigger";
  }
  const action = own(entry, "action");
  if (!isJsonObject(action)) {
    return "lacks an action object";
  }
  const actionType = own(action, "type");
  if (actionType !== "command" && actionType !== "agent") {
    return "has an action type other than command or agent";
  }

  const record: HookRecord = {
    path,
    entryIndex,
    name,
    trigger,
    actionType,
    knownTrigger: isKnownTrigger(trigger),
  };
  const matcher = ownString(entry, "matcher");
  if (matcher !== undefined) {
    record.matcher = matcher;
  }
  if (actionType === "command") {
    const command = ownString(action, "command");
    if (command !== undefined) {
      record.command = command;
    }
  } else {
    const prompt = ownString(action, "prompt");
    if (prompt !== undefined) {
      record.prompt = prompt;
    }
  }
  return record;
}

/**
 * Parse one `.kiro/hooks/<file>.json` file into hook records
 * (Requirements 16.1–16.5). Never throws.
 *
 * Invalid JSON, or a top-level value without a `hooks` array, excludes the
 * whole file with one `invalid-hook-file` issue. Each malformed entry is
 * skipped with an `invalid-hook-entry` issue naming its index. Entries with
 * an unrecognized trigger are kept with `knownTrigger: false`.
 */
export function parseHookFile(file: KiroFile): HookFileResult {
  const { path } = file;
  const parsed = safeJsonParse(file.content);
  if (!parsed.ok) {
    return {
      hooks: [],
      issues: [fileIssue(path, "Hook file is not valid JSON; file excluded.")],
    };
  }
  const entries = isJsonObject(parsed.value) ? own(parsed.value, "hooks") : undefined;
  if (!Array.isArray(entries)) {
    return {
      hooks: [],
      issues: [fileIssue(path, "Hook file has no top-level hooks array; file excluded.")],
    };
  }

  const hooks: HookRecord[] = [];
  const issues: ParseIssue[] = [];
  entries.forEach((entry: unknown, entryIndex) => {
    const result = parseEntry(path, entryIndex, entry);
    if (typeof result === "string") {
      issues.push(entryIssue(path, entryIndex, result));
    } else {
      hooks.push(result);
    }
  });
  return { hooks, issues };
}
