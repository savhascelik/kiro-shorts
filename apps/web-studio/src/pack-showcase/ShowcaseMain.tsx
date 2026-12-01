// Entry of the static showcase (showcase.html): mounts the page into #root.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ShowcaseApp } from "./ShowcaseApp";

const rootElement = document.getElementById("root");
if (rootElement === null) {
  throw new Error('showcase: mount element "#root" not found. Ensure showcase.html contains <div id="root"></div>.');
}

createRoot(rootElement).render(
  <StrictMode>
    <ShowcaseApp />
  </StrictMode>,
);
