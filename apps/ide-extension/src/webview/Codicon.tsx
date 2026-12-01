// One codicon glyph from the bundled codicon.css. Decorative: hidden from
// screen readers, so the text next to it carries the meaning. `size` is the
// glyph's font size in px (codicons default to 16).
export function Codicon({ name, size }: { name: string; size?: number }) {
  return (
    <span
      className={`codicon codicon-${name}`}
      aria-hidden="true"
      style={size === undefined ? undefined : { fontSize: size }}
    />
  );
}
