/**
 * Filter_Tabs (Requirements 5.1–5.6, 12.1): a WAI-ARIA tablist with an All
 * tab followed by one tab per Reel_Kind in `KIND_ORDER`. Each tab shows its
 * Kind_Label and the count of Current_Feed Reels it selects.
 *
 * Focus uses a roving `tabIndex`: the selected tab gets 0, the others -1.
 * ArrowRight and ArrowLeft move focus with wraparound, and Home and End jump
 * to the first and last tab. Moving focus never changes the Kind_Filter;
 * activation is manual, by click, Enter, or Space.
 */
import { useRef, type KeyboardEvent } from "react";
import { KIND_LABELS, KIND_ORDER, type KindCounts } from "../feed/kind-labels";
import type { KindFilter } from "./studio-reducer";

/** The id of the Feed_View tabpanel every tab controls. */
export const FEED_PANEL_ID = "feed-panel";

/** Label of the tab that selects every Reel. */
export const ALL_TAB_LABEL = "All";

/** Tab keys in display order: All first, then `KIND_ORDER`. */
export const TAB_ORDER: readonly KindFilter[] = Object.freeze(["all", ...KIND_ORDER]);

/** The DOM id of the tab for `filter`, used by the tabpanel's `aria-labelledby`. */
export function tabId(filter: KindFilter): string {
  return `tab-${filter}`;
}

/** The label text of the tab for `filter`, without its count. */
export function tabLabel(filter: KindFilter): string {
  return filter === "all" ? ALL_TAB_LABEL : KIND_LABELS[filter];
}

/**
 * The index focus moves to for `key` from `index` among `count` tabs, or
 * `undefined` when the key does not move focus.
 */
export function focusTargetIndex(key: string, index: number, count: number): number | undefined {
  if (count < 1) {
    return undefined;
  }
  switch (key) {
    case "ArrowRight":
      return (index + 1) % count;
    case "ArrowLeft":
      return (index - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return undefined;
  }
}

export interface FilterTabsProps {
  /** The current Kind_Filter; its tab is selected. */
  active: KindFilter;
  /** Reel counts per tab, from `kindCounts`. */
  counts: KindCounts;
  /** Called with the activated tab's Kind_Filter. */
  onChange(filter: KindFilter): void;
}

export function FilterTabs({ active, counts, onChange }: FilterTabsProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "Enter" || event.key === " ") {
      // Handled here so the activation does not depend on the native click.
      event.preventDefault();
      const filter = TAB_ORDER[index];
      if (filter !== undefined) {
        onChange(filter);
      }
      return;
    }
    const target = focusTargetIndex(event.key, index, TAB_ORDER.length);
    if (target === undefined) {
      return;
    }
    event.preventDefault();
    tabRefs.current[target]?.focus();
  };

  return (
    <div className="filter-tabs" role="tablist" aria-label="Reel kinds">
      {TAB_ORDER.map((filter, index) => {
        const selected = filter === active;
        return (
          <button
            key={filter}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            type="button"
            role="tab"
            id={tabId(filter)}
            className="filter-tab"
            aria-selected={selected}
            aria-controls={FEED_PANEL_ID}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(filter)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {`${tabLabel(filter)} `}
            <span className="filter-tab__count">{counts[filter]}</span>
          </button>
        );
      })}
    </div>
  );
}
