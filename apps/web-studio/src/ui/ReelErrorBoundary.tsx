/**
 * Reel_Card error boundary (Requirement 6.8). When anything inside the card
 * (the Reel_Player or its Reel_Composition) throws while rendering, the card
 * shows `This reel could not be rendered` instead. The boundary sits inside
 * the card, so the Feed_View and its navigation keep working.
 *
 * The caught error is never shown, logged, or reported: its message may be
 * derived from reel content (Requirements 11.3, 11.5).
 */
import { Component } from "react";
import type { ReactNode } from "react";
import { RENDER_ERROR_MESSAGE } from "../feed/messages";

/** The default fallback: the fixed render error message as an alert. */
export function ReelRenderError() {
  return (
    <p className="reel-card__status" role="alert">
      {RENDER_ERROR_MESSAGE}
    </p>
  );
}

export interface ReelErrorBoundaryProps {
  children: ReactNode;
  /** Rendered after an error; defaults to `<ReelRenderError />`. */
  fallback?: ReactNode;
}

interface ReelErrorBoundaryState {
  failed: boolean;
}

export class ReelErrorBoundary extends Component<ReelErrorBoundaryProps, ReelErrorBoundaryState> {
  override state: ReelErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ReelErrorBoundaryState {
    return { failed: true };
  }

  override render(): ReactNode {
    if (this.state.failed) {
      return this.props.fallback ?? <ReelRenderError />;
    }
    return this.props.children;
  }
}
