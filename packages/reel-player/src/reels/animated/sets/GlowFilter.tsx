// A soft glow filter for SVG layers: the shape blurred under itself.
// The id must be unique per layer and persona so stacked shorts never share
// a filter with different colours.
export interface GlowFilterProps {
  id: string;
  /** Blur radius in composition px. */
  blur: number;
}
export function GlowFilter({ id, blur }: GlowFilterProps) {
  return (
    <filter id={id} x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  );
}
