/**
 * Studio_Shell (Requirements 1.6, 2.1, 2.6, 3.1, 3.8, 4.2, 5.7, 9.6, 11.1, 12.2).
 *
 * - The initial state is built from the Demo_Feed inside the `useReducer`
 *   initializer, so the Studio starts with a Current_Feed and zero network
 *   requests (Requirements 3.1, 9.6). `initialStudioState` makes the first
 *   Reel the Active_Reel and puts its announcement in `statusMessage`, which
 *   the Status_Region renders on start (Requirements 4.2, 4.9).
 * - `useFeedLoader(dispatch)` and `useHighlighter()` are called once here
 *   (DD4, DD7). Loads go through the loader; the reducer resets the
 *   Kind_Filter to `all` on every new Current_Feed (Requirement 5.7).
 * - The DOM order, which is also the Tab order, is StudioHeader, InputBar,
 *   ShortcutHint, FilterTabs, FeedView, then StatusRegion (Requirement 12.2).
 *   They are the six direct children of the `.studio` grid, in its row order.
 */
import { useCallback, useMemo, useReducer } from "react";
import { kindCounts } from "./feed/kind-labels";
import { buildDemoFeed } from "./feed/load-demo";
import { repoUrlErrorMessage } from "./feed/messages";
import { useFeedLoader } from "./feed/use-feed-loader";
import { useHighlighter } from "./reels/use-highlighter";
import { ThemeStyle } from "./theme/ThemeStyle";
import "./theme/studio.css";
import { FeedView } from "./ui/FeedView";
import { FilterTabs } from "./ui/FilterTabs";
import { InputBar } from "./ui/InputBar";
import { ShortcutHint } from "./ui/ShortcutHint";
import { StatusRegion } from "./ui/StatusRegion";
import { StudioHeader } from "./ui/StudioHeader";
import { initialStudioState, studioReducer } from "./ui/studio-reducer";
import type { KindFilter, StudioState } from "./ui/studio-reducer";

/** `useReducer` initializer: the Demo_Feed as the first Current_Feed (Requirement 3.1). */
function initDemoState(): StudioState {
  return initialStudioState(buildDemoFeed());
}

export function App() {
  const [state, dispatch] = useReducer(studioReducer, undefined, initDemoState);
  const loader = useFeedLoader(dispatch);
  const highlighter = useHighlighter();

  const reels = state.feed.manifest.reels;
  const counts = useMemo(() => kindCounts(reels), [reels]);
  const urlError = state.urlError === undefined ? undefined : repoUrlErrorMessage(state.urlError);

  const onFilterChange = useCallback(
    (filter: KindFilter) => dispatch({ type: "filter-changed", filter }),
    [],
  );

  return (
    <>
      <ThemeStyle />
      <main className="studio">
        <StudioHeader feed={state.feed} />
        <InputBar
          loading={state.loadStatus === "loading"}
          {...(urlError === undefined ? {} : { urlError })}
          onFetch={loader.fetchRepo}
          onCancel={loader.cancel}
          onLoadFile={loader.loadFile}
          onLoadDemo={loader.loadDemo}
        />
        <ShortcutHint />
        <FilterTabs active={state.kindFilter} counts={counts} onChange={onFilterChange} />
        <FeedView state={state} dispatch={dispatch} highlighter={highlighter} />
        <StatusRegion statusText={state.statusMessage} alertLines={state.alertLines} />
      </main>
    </>
  );
}

export default App;
