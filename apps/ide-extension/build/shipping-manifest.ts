// Turns the workspace manifest (@kiro-shorts/ide-extension) into the manifest
// shipped inside the .vsix. VS Code rejects scoped names, and the .vsix carries
// no dependencies (everything is bundled), so only extension fields are kept.
export const EXTENSION_NAME = "kiro-shorts";

/** Top-level fields copied from the workspace manifest, in output order. */
const SHIPPED_FIELDS = [
  "displayName",
  "description",
  "version",
  "publisher",
  "license",
  "engines",
  "main",
  "activationEvents",
  "extensionKind",
  "categories",
  "capabilities",
  "contributes",
  "keywords",
  "icon",
  "galleryBanner",
  "repository",
  "homepage",
  "bugs",
] as const;

export type Manifest = Record<string, unknown>;

/** Returns a new shipping manifest; the input is not mutated. */
export function toShippingManifest(workspaceManifest: Manifest): Manifest {
  const shipped: Manifest = { name: EXTENSION_NAME };
  for (const field of SHIPPED_FIELDS) {
    const value = workspaceManifest[field];
    if (value === undefined) continue;
    if (field === "engines") {
      const vscode = (value as Record<string, unknown>)["vscode"];
      if (vscode !== undefined) shipped[field] = { vscode };
      continue;
    }
    shipped[field] = structuredClone(value);
  }
  return shipped;
}
