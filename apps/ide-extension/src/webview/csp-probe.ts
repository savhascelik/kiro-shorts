// Collects Content-Security-Policy violations from the moment this module
// loads. main.tsx imports it first, so violations raised while the rest of
// the bundle loads are caught too.
const violations: string[] = [];
if (typeof document !== "undefined") {
  document.addEventListener("securitypolicyviolation", (event) => {
    violations.push(`${event.violatedDirective} ${event.blockedURI}`);
  });
}
/** Every violation seen so far, as `<directive> <blocked URI>`. */
export function cspViolations(): string[] {
  return [...violations];
}
