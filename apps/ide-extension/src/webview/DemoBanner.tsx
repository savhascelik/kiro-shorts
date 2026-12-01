// The strip above the feed in Demo mode: says that the shorts are the
// bundled demo (not the user's work) and leaves the mode.
import { Codicon } from "./Codicon";
import { linkButtonStyle, noticeStyle } from "./styles";
import { postToHost } from "./vscode-api";
export const DEMO_BANNER_TEXT = "Demo mode: bundled shorts with a pre-generated neural voice. Your own shorts are not touched.";
export function DemoBanner() {
  return (
    <div style={{ ...noticeStyle, display: "flex", alignItems: "center", gap: 6 }} role="status" data-testid="demo-banner">
      <Codicon name="beaker" />
      <span style={{ flex: 1 }}>{DEMO_BANNER_TEXT}</span>
      <button type="button" style={linkButtonStyle} onClick={() => postToHost({ type: "demo", on: false })}>
        Exit demo
      </button>
    </div>
  );
}
