// What the feed shows without a story to play: recording is off, shorts are
// off, or nothing was worth a short yet. Each offers the settings.
import { Codicon } from "./Codicon";
import { headingStyle, linkButtonStyle, mutedStyle, rootStyle } from "./styles";
export type EmptyReason = "recording-off" | "shorts-off" | "nothing-yet";
const TEXTS: Record<EmptyReason, { icon: string; title: string; body: string }> = {
  "recording-off": {
    icon: "circle-slash",
    title: "Recording is off",
    body: "Turn recording on in the settings, then work with Kiro: each story you finish becomes a short here.",
  },
  "shorts-off": {
    icon: "eye-closed",
    title: "Shorts are off",
    body: "Kiro Shorts still records your work. Turn shorts on in the settings to watch it.",
  },
  "nothing-yet": {
    icon: "history",
    title: "Nothing worth a short yet",
    body: "A story appears when Kiro changes two files, or eight lines in one file.",
  },
};
export function EmptyFeed({ reason, onOpenSettings }: { reason: EmptyReason; onOpenSettings: () => void }) {
  const text = TEXTS[reason];
  return (
    <main style={rootStyle} aria-label="Kiro Shorts feed" data-empty={reason}>
      <h2 style={headingStyle}>
        <Codicon name={text.icon} />
        {text.title}
      </h2>
      <p style={mutedStyle}>{text.body}</p>
      <button type="button" style={linkButtonStyle} onClick={onOpenSettings}>
        Open settings
      </button>
    </main>
  );
}
