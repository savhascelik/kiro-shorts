// Error boundary around a mounted composition. A throwing composition shows
// `fallback()` (or nothing); the error itself is never shown or logged,
// because its message may come from reel content.
import { Component } from "react";
import type { ReactNode } from "react";
export interface RenderBoundaryProps {
  fallback?: (() => ReactNode) | undefined;
  children?: ReactNode;
}
interface RenderBoundaryState {
  failed: boolean;
}
export class RenderBoundary extends Component<RenderBoundaryProps, RenderBoundaryState> {
  override state: RenderBoundaryState = { failed: false };
  static getDerivedStateFromError(): RenderBoundaryState {
    return { failed: true };
  }
  override render(): ReactNode {
    if (this.state.failed) return this.props.fallback?.() ?? null;
    return this.props.children;
  }
}
