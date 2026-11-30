/**
 * Status_Region (Requirement 12.4): a polite live region for progress and
 * Active_Reel announcements, plus a `role="alert"` block for load errors
 * with one line per entry. The alert block is rendered only when
 * `alertLines` is non-empty.
 */

export interface StatusRegionProps {
  /** Progress or Active_Reel announcement text. */
  statusText: string;
  /** Load error lines from `formatLoadError`; empty when there is no error. */
  alertLines: readonly string[];
}

export function StatusRegion({ statusText, alertLines }: StatusRegionProps) {
  return (
    <div className="status-region">
      <div role="status" aria-live="polite">
        {statusText}
      </div>
      {alertLines.length > 0 ? (
        <div role="alert" className="alert-lines">
          {alertLines.map((line, index) => (
            <div key={index}>{line}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
