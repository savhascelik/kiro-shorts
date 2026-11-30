// apps/web-studio/src/theme/ThemeStyle.tsx
// Emits `:root { --ks-* }` custom properties from THEME, so studio.css reads
// every color, font, and spacing value from the single token source
// (Requirement 2.2).
import { THEME, type Theme } from "./tokens";

/** Maps a camelCase token key to its CSS custom property name, e.g. `surfaceRaised` → `--ks-surface-raised`. */
export function cssVarName(key: string): string {
  return `--ks-${key.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`)}`;
}

/** Builds the `:root` rule that declares one `--ks-*` property per token, in THEME key order. */
export function themeRootCss(theme: Theme = THEME): string {
  const declarations = Object.entries(theme).map(
    ([key, value]) => `  ${cssVarName(key)}: ${value};`,
  );
  return `:root {\n${declarations.join("\n")}\n}`;
}

const ROOT_CSS = themeRootCss();

/** Renders the theme custom properties as a `<style>` element. */
export function ThemeStyle() {
  return <style data-ks-theme="">{ROOT_CSS}</style>;
}

export default ThemeStyle;
