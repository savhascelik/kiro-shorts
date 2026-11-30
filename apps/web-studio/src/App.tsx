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
 *   ShortcutHint, FilterTabs, ReelPlaylist, FeedView, then StatusRegion
 *   (Requirement 12.2). They are the direct children of the `.studio` grid.
 *   CSS grid areas put FilterTabs and the playlist in a left sidebar on
 *   desktop; on narrow screens the playlist is hidden and FilterTabs become
 *   a row above the feed. The DOM order stays the same.
 */
import { useCallback, useMemo, useReducer } from "react";
import { useHighlighter } from "@kiro-shorts/reel-player";
import { kindCounts } from "./feed/kind-labels";
import { buildDemoFeed } from "./feed/load-demo";
import { SELF_FEED } from "./feed/load-self";
import { SHOWCASE_FEED } from "./feed/load-showcase";
import { repoUrlErrorMessage } from "./feed/messages";
import { useFeedLoader } from "./feed/use-feed-loader";
import { ThemeStyle } from "./theme/ThemeStyle";
import "./theme/studio.css";
import { FeedView } from "./ui/FeedView";
import { FilterTabs } from "./ui/FilterTabs";
import { InputBar } from "./ui/InputBar";
import { ShortcutHint } from "./ui/ShortcutHint";
import { StatusRegion } from "./ui/StatusRegion";
import { StudioHeader } from "./ui/StudioHeader";
import { ReelPlaylist } from "./ui/ReelPlaylist";
import { initialStudioState, studioReducer, visibleReels } from "./ui/studio-reducer";
import { useReducedMotion } from "./ui/use-reduced-motion";
import type { KindFilter, StudioState } from "./ui/studio-reducer";

/**
 * `useReducer` initializer: the narrated Showcase_Feed, else this repository's
 * Self_Feed, else the Demo_Feed (Requirement 3.1; narrator-voice 8.1). All are
 * bundled; zero requests.
 */
function initStartState(): StudioState {
  return initialStudioState(SHOWCASE_FEED ?? SELF_FEED ?? buildDemoFeed());
}

/** True when a repository feed (Showcase or Self) exists for the This Repo button. */
const HAS_REPO_FEED = SHOWCASE_FEED !== undefined || SELF_FEED !== undefined;

export function App() {
  const [state, dispatch] = useReducer(studioReducer, undefined, initStartState);
  const loader = useFeedLoader(dispatch);
  const highlighter = useHighlighter();

  const reels = state.feed.manifest.reels;
  const counts = useMemo(() => kindCounts(reels), [reels]);
  const urlError = state.urlError === undefined ? undefined : repoUrlErrorMessage(state.urlError);

  const onFilterChange = useCallback(
    (filter: KindFilter) => dispatch({ type: "filter-changed", filter }),
    [],
  );
  const visible = useMemo(
    () => visibleReels(state.feed, state.kindFilter),
    [state.feed, state.kindFilter],
  );
  const onSelectReel = useCallback(
    (index: number) => dispatch({ type: "active-changed", index }),
    [],
  );
  const reducedMotion = useReducedMotion();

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
          {...(HAS_REPO_FEED ? { onLoadSelf: loader.loadSelf } : {})}
        />
        <ShortcutHint />
        <FilterTabs active={state.kindFilter} counts={counts} onChange={onFilterChange} />
        <ReelPlaylist
          reels={visible}
          activeIndex={state.activeIndex}
          highlighter={highlighter}
          onSelect={onSelectReel}
          reducedMotion={reducedMotion}
        />
        <FeedView state={state} dispatch={dispatch} highlighter={highlighter} />
        <StatusRegion statusText={state.statusMessage} alertLines={state.alertLines} />
      </main>
    </>
  );
}

export default App;
