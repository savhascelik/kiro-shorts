/**
 * Spec artifact parsing: `.kiro/specs/<name>/{requirements,design,tasks}.md`
 * (Requirements 14.2, 14.3, 14.4, 14.6).
 *
 * Each parser takes one file's LF-normalized, already-redacted content and
 * returns the corresponding SpecRecord part. Unrecognized structure yields
 * empty lists and the first `# ` heading (or "") as the title. Requirement 14
 * defines no Parse_Issues for these files, so none are produced. Structure
 * inside fenced code blocks is ignored. Nothing here throws.
 */

import { firstHeadingTitle, isBlank, parseHeading, scanLines } from "./markdown.js";
import type {
  AcceptanceCriterion,
  DesignDoc,
  DesignProperty,
  Requirement,
  RequirementsDoc,
  TaskItem,
  TasksDoc,
} from "./types.js";

const REQUIREMENT_HEADING_RE = /^Requirement[ \t]+([0-9]+)[ \t]*(?::[ \t]*(.*))?$/;
const PROPERTY_HEADING_RE = /^Property[ \t]+([0-9]+)[ \t]*(?::[ \t]*(.*))?$/;
const ACCEPTANCE_CRITERIA = "Acceptance Criteria";
const USER_STORY_MARK = "**User Story:**";
const VALIDATES_MARK = "**Validates: Requirements";
const TASK_REQUIREMENTS_MARK = "_Requirements:";
/** A top-level numbered list item; 3+ spaces of indent would be nested. */
const CRITERION_RE = /^ {0,2}[0-9]+[.)][ \t]+(.*)$/;
/** `- [ ]`, `- [x]`, or `- [-]`, an optional `*`, then the item text. */
const TASK_RE = /^([ \t]*)- \[([ x-])\](\*)?(?:[ \t]+(.*))?$/;
/** Any other single-character checkbox, such as `- [~]` or `- [X]`. */
const OTHER_CHECKBOX_RE = /^[ \t]*- \[[^\]]\]/;
/** Leading task ID such as `7`, `7.` or `7.4`, then the title. */
const TASK_ID_RE = /^([0-9]+(?:\.[0-9]+)*)\.?(?:[ \t]+(.*))?$/;
const REQUIREMENT_ID_RE = /[0-9]+(?:\.[0-9]+)*/g;

/** Requirement IDs (`1`, `2.3`, …) found in `text`, in order, without duplicates. */
function extractIds(text: string, into: string[] = []): string[] {
  for (const match of text.matchAll(REQUIREMENT_ID_RE)) {
    const id = match[0];
    if (!into.includes(id)) into.push(id);
  }
  return into;
}

/** The text after `mark` up to `closing` (or end of line), or undefined if `mark` is absent. */
function textAfterMark(line: string, mark: string, closing: string): string | undefined {
  const start = line.indexOf(mark);
  if (start < 0) return undefined;
  const from = start + mark.length;
  const end = line.indexOf(closing, from);
  return end < 0 ? line.slice(from) : line.slice(from, end);
}

/** Parse a requirements file (Requirement 14.2, 14.6). */
export function parseRequirementsDoc(text: string): RequirementsDoc {
  const items: Requirement[] = [];
  let current: Requirement | undefined;
  let inCriteria = false;
  let inStory = false;
  let criterion: AcceptanceCriterion | undefined;

  for (const entry of scanLines(text)) {
    const line = entry.text;
    if (entry.fenced || isBlank(line)) {
      inStory = false;
      criterion = undefined;
      continue;
    }
    const heading = parseHeading(line);
    if (heading !== undefined) {
      inStory = false;
      criterion = undefined;
      inCriteria = false;
      const match = heading.level === 3 ? REQUIREMENT_HEADING_RE.exec(heading.text) : null;
      const id = match?.[1];
      if (match !== null && id !== undefined) {
        current = { id, title: (match[2] ?? "").trim(), userStory: "", criteria: [] };
        items.push(current);
      } else if (heading.level <= 3) {
        current = undefined;
      } else {
        inCriteria = current !== undefined && heading.level === 4 && heading.text === ACCEPTANCE_CRITERIA;
      }
      continue;
    }
    if (current === undefined) continue;

    const trimmed = line.trim();
    if (trimmed.startsWith(USER_STORY_MARK) && current.userStory === "") {
      current.userStory = trimmed.slice(USER_STORY_MARK.length).trim();
      inStory = true;
      continue;
    }
    if (inStory) {
      current.userStory = joinText(current.userStory, trimmed);
      continue;
    }
    if (!inCriteria) continue;
    const item = CRITERION_RE.exec(line);
    if (item !== null) {
      criterion = { id: `${current.id}.${current.criteria.length + 1}`, text: (item[1] ?? "").trim() };
      current.criteria.push(criterion);
    } else if (criterion !== undefined) {
      criterion.text = joinText(criterion.text, trimmed);
    }
  }
  return { title: firstHeadingTitle(text) ?? "", items };
}

/** Parse a design file (Requirement 14.3, 14.6). */
export function parseDesignDoc(text: string): DesignDoc {
  const sections: string[] = [];
  const properties: DesignProperty[] = [];
  let current: DesignProperty | undefined;

  for (const entry of scanLines(text)) {
    if (entry.fenced) continue;
    const line = entry.text;
    const heading = parseHeading(line);
    if (heading !== undefined) {
      current = undefined;
      if (heading.level === 2) {
        sections.push(heading.text);
        continue;
      }
      const match = heading.level === 3 ? PROPERTY_HEADING_RE.exec(heading.text) : null;
      const id = match?.[1];
      if (match !== null && id !== undefined) {
        current = { id, title: (match[2] ?? "").trim(), statement: "", validates: [] };
        properties.push(current);
      }
      continue;
    }
    if (current === undefined || isBlank(line)) continue;
    const validates = textAfterMark(line, VALIDATES_MARK, "**");
    if (validates !== undefined) {
      extractIds(validates, current.validates);
      continue;
    }
    current.statement = joinText(current.statement, line.trim());
  }
  return { title: firstHeadingTitle(text) ?? "", sections, properties };
}

/** Parse a tasks file (Requirement 14.4, 14.6). */
export function parseTasksDoc(text: string): TasksDoc {
  const items: TaskItem[] = [];
  let current: TaskItem | undefined;

  for (const entry of scanLines(text)) {
    if (entry.fenced) continue;
    const line = entry.text;
    const task = TASK_RE.exec(line);
    if (task !== null) {
      current = buildTask(task[1] ?? "", task[2] ?? " ", task[3] === "*", (task[4] ?? "").trim());
      items.push(current);
    } else if (OTHER_CHECKBOX_RE.test(line)) {
      // An unrecognized checkbox (e.g. `- [~]`) is not extracted, and its
      // `_Requirements:` lines must not be attributed to the previous task.
      current = undefined;
    }
    if (current === undefined) continue;
    const refs = textAfterMark(line, TASK_REQUIREMENTS_MARK, "_");
    if (refs !== undefined) extractIds(refs, current.requirements);
  }
  return { title: firstHeadingTitle(text) ?? "", items };
}

function buildTask(indent: string, mark: string, optional: boolean, rest: string): TaskItem {
  const idMatch = TASK_ID_RE.exec(rest);
  const id = idMatch?.[1] ?? "";
  const title = idMatch === null ? rest : (idMatch[2] ?? "").trim();
  return {
    id,
    title,
    completed: mark === "x",
    optional,
    level: indent.length === 0 ? 0 : 1,
    requirements: [],
  };
}

/** Join two text fragments with a single space, skipping empty ones. */
function joinText(left: string, right: string): string {
  if (left.length === 0) return right;
  if (right.length === 0) return left;
  return `${left} ${right}`;
}
