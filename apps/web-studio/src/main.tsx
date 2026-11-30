// apps/web-studio/src/main.tsx
// Web studio entry module: finds the #root element from index.html and
// mounts the root <App /> component into it.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

const rootElement = document.getElementById("root");

// Fail loudly instead of passing null into createRoot.
if (rootElement === null) {
  throw new Error(
    'web-studio: mount element "#root" not found. Ensure index.html contains <div id="root"></div>.',
  );
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
