/**
 * Feed loader hook: starts and supersedes feed loads (design: Feed loader
 * hook, DD7).
 *
 * Every load gets an incrementing generation id. A result is dispatched only
 * while its generation is still current, so a late result of an earlier load
 * (a slow file read) is discarded. Unmounting retires the current generation.
 *
 * The hook issues zero network requests: every Feed_Source is bundled or read
 * from a local file the user picked.
 */
import { useEffect, useMemo, useRef } from "react";
import type { Dispatch } from "react";
import type { StudioAction } from "../ui/studio-reducer";
import { isStoryboardFileName, readLocalFile } from "./file-loader";
import { buildDemoFeed } from "./load-demo";
import { loadGitLogText } from "./load-git-log";
import { SELF_FEED } from "./load-self";
import { SHOWCASE_FEED } from "./load-showcase";
import { loadStoryboardText } from "./load-storyboard";
import type { LoadResult } from "./types";

export interface FeedLoader {
  /** Sets the Demo_Feed as the Current_Feed (Requirement 3.8). Still bumps the generation. */
  loadDemo(): void;
  /** Sets this repository's Showcase_Feed, else its Self_Feed, else the Demo_Feed. */
  loadSelf(): void;
  /** Reads a local file and routes `.json` to the storyboard loader, else git log. */
  loadFile(file: Pick<File, "name" | "size" | "text">): void;
}

/** One started load: whether its generation is still the current one. */
interface LoadTicket {
  isCurrent(): boolean;
}

export function useFeedLoader(dispatch: Dispatch<StudioAction>): FeedLoader {
  const generationRef = useRef(0);

  // Unmount: retire the current generation so a pending file read is dropped.
  useEffect(
    () => () => {
      generationRef.current += 1;
    },
    [],
  );

  return useMemo(() => {
    /** DD7: bump the generation and announce the start. */
    const startLoad = (): LoadTicket => {
      generationRef.current += 1;
      const generation = generationRef.current;
      dispatch({ type: "load-started" });
      return { isCurrent: () => generation === generationRef.current };
    };

    const dispatchResult = (ticket: LoadTicket, result: LoadResult): void => {
      if (!ticket.isCurrent()) return;
      if (result.ok) dispatch({ type: "feed-loaded", feed: result.feed });
      else dispatch({ type: "load-failed", error: result.error });
    };

    const loadDemo = (): void => {
      const ticket = startLoad();
      dispatchResult(ticket, { ok: true, feed: buildDemoFeed() });
    };

    const loadSelf = (): void => {
      const ticket = startLoad();
      dispatchResult(ticket, { ok: true, feed: SHOWCASE_FEED ?? SELF_FEED ?? buildDemoFeed() });
    };

    const loadFile = (file: Pick<File, "name" | "size" | "text">): void => {
      const ticket = startLoad();
      // readLocalFile checks Max_File_Size before reading (Requirement 10.3).
      void readLocalFile(file).then((read) => {
        if (!ticket.isCurrent()) return;
        if (!read.ok) {
          dispatchResult(ticket, { ok: false, error: { kind: read.error } });
          return;
        }
        const result = isStoryboardFileName(file.name)
          ? loadStoryboardText(read.text)
          : loadGitLogText(file.name, read.text);
        dispatchResult(ticket, result);
      });
    };

    return { loadDemo, loadSelf, loadFile };
  }, [dispatch]);
}
