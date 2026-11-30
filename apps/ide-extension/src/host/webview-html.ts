// HTML for the Kiro Shorts webview. Pure. The CSP allows only the webview's
// own resource origin (`cspSource`) and the one nonce-tagged module script:
// no eval, no WebAssembly compilation, no remote origins. Inline styles are
// allowed because Remotion and the panel views set `style` attributes.
export interface WebviewHtmlInput {
  /** `webview.cspSource` of the panel. */
  cspSource: string;
  /** Fresh random nonce for this HTML document. */
  nonce: string;
  /** `webview.asWebviewUri(...)` of `dist/webview/webview.js`, as a string. */
  scriptUri: string;
}
/** The Content-Security-Policy of the panel document. */
export function buildCsp(cspSource: string, nonce: string): string {
  return [
    "default-src 'none'",
    `img-src ${cspSource} data: blob:`,
    `media-src ${cspSource} data: blob:`,
    `font-src ${cspSource}`,
    `style-src ${cspSource} 'unsafe-inline'`,
    `script-src 'nonce-${nonce}' ${cspSource}`,
    `connect-src ${cspSource}`,
  ].join("; ");
}
function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
/** The full HTML document: a `#root` element and one module script. */
export function buildWebviewHtml({ cspSource, nonce, scriptUri }: WebviewHtmlInput): string {
  const csp = escapeAttribute(buildCsp(cspSource, nonce));
  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="UTF-8">',
    `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    "<title>Kiro Shorts</title>",
    "</head>",
    "<body>",
    '<div id="root"></div>',
    `<script type="module" nonce="${escapeAttribute(nonce)}" src="${escapeAttribute(scriptUri)}"></script>`,
    "</body>",
    "</html>",
    "",
  ].join("\n");
}
