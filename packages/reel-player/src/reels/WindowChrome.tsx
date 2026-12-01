// Window chrome of a code card: three traffic-light dots in a row, drawn
// above the card header when a `CodeLook` asks for it. Static data only.
import { REEL_TOKENS } from "./tokens";

/** Close, minimise and zoom dot colours. */
export const WINDOW_DOTS = ["#ff5f57", "#febc2e", "#28c840"] as const;
const DOT_SIZE = 22;

/** The three window dots. */
export function WindowChrome() {
  return (
    <div
      data-testid="window-chrome"
      aria-hidden="true"
      style={{
        display: "flex",
        gap: 14,
        padding: "20px 28px 0",
        flex: "none",
        background: REEL_TOKENS.surface,
      }}
    >
      {WINDOW_DOTS.map((color) => (
        <span
          key={color}
          style={{
            width: DOT_SIZE,
            height: DOT_SIZE,
            borderRadius: "50%",
            background: color,
            boxShadow: `0 0 10px ${color}88`,
          }}
        />
      ))}
    </div>
  );
}
