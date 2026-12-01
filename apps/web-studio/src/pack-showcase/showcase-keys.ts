// Keyboard of the showcase. One pure mapping from a key to an intent, so the
// page, the help text and the tests share one table.
export type ShowcaseIntent = "toggle" | "next" | "previous" | "mute" | "record" | "fullscreen" | { jump: number };

/** The keys the showcase answers to, for the help line and the README. */
export const KEY_HELP: readonly { keys: string; does: string }[] = [
  { keys: "Space or K", does: "play or pause" },
  { keys: "N or Right", does: "next short" },
  { keys: "P or Left", does: "previous short" },
  { keys: "1 to 9", does: "jump to a short" },
  { keys: "M", does: "mute or unmute" },
  { keys: "R", does: "recording mode: only the short, no page" },
  { keys: "F", does: "fullscreen" },
];

/** The intent of a `KeyboardEvent.key`, or null when the showcase ignores it. */
export function intentOf(key: string): ShowcaseIntent | null {
  switch (key) {
    case " ":
    case "k":
    case "K":
      return "toggle";
    case "n":
    case "N":
    case "ArrowRight":
      return "next";
    case "p":
    case "P":
    case "ArrowLeft":
      return "previous";
    case "m":
    case "M":
      return "mute";
    case "r":
    case "R":
      return "record";
    case "f":
    case "F":
      return "fullscreen";
    default:
      return /^[1-9]$/.test(key) ? { jump: Number(key) - 1 } : null;
  }
}

/** True for `?record`, `?record=1` and `#record`: the page starts in recording mode. */
export function recordingRequested(search: string, hash: string): boolean {
  const value = new URLSearchParams(search).get("record");
  return (value !== null && value !== "0" && value !== "false") || hash === "#record";
}

/** True for `?loop`: the last short is followed by the first. */
export function loopRequested(search: string): boolean {
  const value = new URLSearchParams(search).get("loop");
  return value !== null && value !== "0" && value !== "false";
}
