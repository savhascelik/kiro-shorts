// One codicon glyph from the bundled codicon.css. Decorative: hidden from
// screen readers, so the text next to it carries the meaning.
export function Codicon({ name }: { name: string }) {
  return <span className={`codicon codicon-${name}`} aria-hidden="true" />;
}
