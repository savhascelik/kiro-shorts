// Optional click handler for code line numbers. A host that can open files
// (the IDE panel) provides it; the after-side gutter numbers of a code Scene
// then call it with the Scene path and the line number. Without a provider
// the gutter is plain text, as in the web studio.
import { createContext } from "react";
/** Called with a repository-relative path and a 1-based line number. */
export type CodeLineClickHandler = (path: string, line: number) => void;
export const CodeLineClickContext = createContext<CodeLineClickHandler | null>(null);
