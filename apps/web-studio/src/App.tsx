// apps/web-studio/src/App.tsx
// Root component. Imports from @kiro-shorts/core-parser to prove the
// workspace dependency resolves in dev, build, typecheck, and tests.
import { CORE_PARSER_NAME, clampFrame } from "@kiro-shorts/core-parser";

/** Frame count used for the foundation demo of clampFrame. */
const DEMO_TOTAL_FRAMES = 30;
/** Deliberately out-of-range frame, clamped to the last valid index. */
const DEMO_FRAME = 42;

export function App() {
  const clamped = clampFrame(DEMO_FRAME, DEMO_TOTAL_FRAMES);

  return (
    <main>
      <h1>kiro-shorts studio</h1>
      <p>
        Powered by <code>{CORE_PARSER_NAME}</code>
      </p>
      <p>
        clampFrame({DEMO_FRAME}, {DEMO_TOTAL_FRAMES}) = {clamped}
      </p>
    </main>
  );
}

export default App;
