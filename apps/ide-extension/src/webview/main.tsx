// Webview entry. `#root` names its surface: the Reels feed in the side bar,
// or the channel page in the editor area, whose app loads as a lazy chunk.
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
const ChannelApp = lazy(() => import("./channel/ChannelApp").then((module) => ({ default: module.ChannelApp })));
const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      {root.dataset.surface === "channel" ? (
        <Suspense fallback={null}>
          <ChannelApp />
        </Suspense>
      ) : (
        <App />
      )}
    </StrictMode>,
  );
}
