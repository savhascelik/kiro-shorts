/**
 * Feed_View key handling (Requirements 4.3, 4.4, 4.11, 6.6): maps a key press
 * to a feed intent and applies the target guards.
 *
 * - ArrowDown and PageDown → `next`; ArrowUp and PageUp → `previous`;
 *   Space, `k`, and `K` → `toggle`.
 * - Every intent is ignored when the target is a text field, so the field
 *   keeps its own caret and scroll keys (Requirement 4.11).
 * - `toggle` is also ignored when the target is a button or sits inside the
 *   Player, so native activation and the Player controls keep Space
 *   (Requirement 6.6).
 * - Presses with Ctrl, Alt, or Meta are left to the browser.
 *
 * Pure: no React, no DOM globals beyond the event target passed in.
 */

export type FeedIntent = "next" | "previous" | "toggle";

/** Class name on the Player's root element, used by the "inside the Player" guard. */
export const REEL_PLAYER_CLASS = "reel-player";

const KEY_INTENTS: Readonly<Record<string, FeedIntent>> = Object.freeze({
  ArrowDown: "next",
  PageDown: "next",
  ArrowUp: "previous",
  PageUp: "previous",
  " ": "toggle",
  Spacebar: "toggle",
  k: "toggle",
  K: "toggle",
});

/** `input` types that are not text fields; every other type is one. */
const NON_TEXT_INPUT_TYPES: ReadonlySet<string> = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

const TEXT_FIELD_SELECTOR = 'textarea, [contenteditable]:not([contenteditable="false"])';
const BUTTON_SELECTOR = 'button, [role="button"]';

/** The intent for `key`, or `undefined` when the Feed_View does not handle it. */
export function keyIntent(key: string): FeedIntent | undefined {
  return Object.hasOwn(KEY_INTENTS, key) ? KEY_INTENTS[key] : undefined;
}

/** `target` as an Element, or `null` for non-element targets. */
function asElement(target: EventTarget | null): Element | null {
  if (target === null || typeof (target as Element).closest !== "function") {
    return null;
  }
  return target as Element;
}

/** True for an `input` of a text type, a `textarea`, or editable content. */
export function isTextField(target: EventTarget | null): boolean {
  const element = asElement(target);
  if (element === null) {
    return false;
  }
  if (element.tagName === "INPUT") {
    const type = (element.getAttribute("type") ?? "text").toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(type);
  }
  return element.closest(TEXT_FIELD_SELECTOR) !== null;
}

/** True when `target` is a button. */
export function isButton(target: EventTarget | null): boolean {
  return asElement(target)?.closest(BUTTON_SELECTOR) != null;
}

/** True when `target` sits inside the Player element. */
export function isInsidePlayer(target: EventTarget | null): boolean {
  return asElement(target)?.closest(`.${REEL_PLAYER_CLASS}`) != null;
}

/** The key event fields `feedKeyIntent` reads. */
export interface FeedKeyEvent {
  key: string;
  target: EventTarget | null;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
}

/** The intent of `event` after the target guards, or `undefined` to ignore it. */
export function feedKeyIntent(event: FeedKeyEvent): FeedIntent | undefined {
  if (event.ctrlKey === true || event.altKey === true || event.metaKey === true) {
    return undefined;
  }
  const intent = keyIntent(event.key);
  if (intent === undefined || isTextField(event.target)) {
    return undefined;
  }
  if (intent === "toggle" && (isButton(event.target) || isInsidePlayer(event.target))) {
    return undefined;
  }
  return intent;
}
