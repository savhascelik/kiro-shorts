/**
 * Feed loader hook: starts, supersedes, and cancels feed loads (design:
 * Feed loader hook, DD7).
 *
 * Every load gets an incrementing generation id and its own
 * `AbortController`. Starting a load aborts the previous one, and a result is
 * dispatched only while its generation is still current, so a late result of
 * an earlier load is discarded (Requirements 9.9, 9.10). Unmounting aborts the
 * in-flight load and retires its generation.
 *
 * The hook issues zero network requests on its own: only an explicit
 * `fetchRepo` call with a valid URL reaches the Repo_Fetcher
 * (Requirements 9.3, 9.6).
 */
import { useEffect, useMemo, useRef } from "react";
import type { Dispatch } from "react";
import type { StudioAction } from "../ui/studio-reducer";
import { isStoryboardFileName, readLocalFile } from "./file-loader";
import { buildDemoFeed } from "./load-demo";
import { loadGitLogText } from "./load-git-log";
import { SELF_FEED } from "./load-self";
import { SHOWCASE_FEED } from "./load-showcase";
import { buildGithubFeed } from "./load-github";
import { loadStoryboardText } from "./load-storyboard";
import { fetchRepoPayloads } from "./repo-fetcher";
import { toRepoTarget } from "./repo-target";
import type { LoadResult } from "./types";

export interface FeedLoader {
  /** Sets the Demo_Feed as the Current_Feed (Requirement 3.8). Still bumps the generation. */
  loadDemo(): void;
  /** Sets this repository's Showcase_Feed, else its Self_Feed, else the Demo_Feed. */
  loadSelf(): void;
  /** Validates first; an invalid URL dispatches `url-invalid` and issues zero requests. */
  fetchRepo(rawUrl: string): void;
  /** Reads a local file and routes `.json` to the storyboard loader, else git log. */
  loadFile(file: Pick<File, "name" | "size" | "text">): void;
  /** Aborts the current load and keeps the Current_Feed (Requirement 9.9). */
  cancel(): void;
}

/** One started load: its generation id and abort signal. */
interface LoadTicket {
  signal: AbortSignal;
  isCurrent(): boolean;
}

export function useFeedLoader(
  dispatch: Dispatch<StudioAction>,
  fetchImpl?: typeof fetch,
): FeedLoader {
  const generationRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  // Unmount: abort any in-flight load and retire its generation.
  useEffect(
    () => () => {
      controllerRef.current?.abort();
      controllerRef.current = null;
      generationRef.current += 1;
    },
    [],
  );

  return useMemo(() => {
    /** DD7: abort the previous load, bump the generation, announce the start. */
    const startLoad = (): LoadTicket => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      generationRef.current += 1;
      const generation = generationRef.current;
      dispatch({ type: "load-started" });
      return {
        signal: controller.signal,
        isCurrent: () => generation === generationRef.current,
      };
    };

    /** Clears the controller once its load settles, if it is still the current one. */
    const finish = (ticket: LoadTicket): void => {
      if (ticket.isCurrent()) controllerRef.current = null;
    };

    const dispatchResult = (ticket: LoadTicket, result: LoadResult): void => {
      if (!ticket.isCurrent()) return;
      finish(ticket);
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

    const fetchRepo = (rawUrl: string): void => {
      const parsed = toRepoTarget(rawUrl);
      if (!parsed.ok) {
        // Zero requests; any in-flight load is left untouched.
        dispatch({ type: "url-invalid", code: parsed.code });
        return;
      }
      const { target } = parsed;
      const ticket = startLoad();
      void fetchRepoPayloads(target, {
        signal: ticket.signal,
        fetchImpl,
        onProgress: (progress) => {
          if (ticket.isCurrent()) dispatch({ type: "load-progress", progress });
        },
      }).then(
        (outcome) => {
          if (!ticket.isCurrent()) return;
          if (outcome.ok) {
            dispatchResult(ticket, { ok: true, feed: buildGithubFeed(target, outcome.payloads) });
          } else if ("aborted" in outcome) {
            // Aborts come from cancel/supersede/unmount, which already retired
            // this generation; nothing to dispatch.
            finish(ticket);
          } else {
            dispatchResult(ticket, { ok: false, error: outcome.error });
          }
        },
        () => {
          // fetchRepoPayloads never rejects for request failures; an unexpected
          // rejection still ends the load instead of leaving it "loading".
          dispatchResult(ticket, { ok: false, error: { kind: "network" } });
        },
      );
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

    const cancel = (): void => {
      controllerRef.current?.abort();
      controllerRef.current = null;
      generationRef.current += 1;
      dispatch({ type: "load-cancelled" });
    };

    return { loadDemo, loadSelf, fetchRepo, loadFile, cancel };
  }, [dispatch, fetchImpl]);
}
