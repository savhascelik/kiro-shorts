// HTML for the Kiro Shorts webview. Pure. The CSP allows only the webview's
// own resource origin (`cspSource`) and the one nonce-tagged module script:
// no eval, no WebAssembly compilation, no remote origins. The one stylesheet
// is the bundled `codicon.css`; inline styles are allowed because the view
// and the reel set `style` attributes.
export interface WebviewHtmlInput {
  /** `webview.cspSource` of the view. */
  cspSource: string;
  /** Fresh random nonce for this HTML document. */
  nonce: string;
  /** `webview.asWebviewUri(...)` of `dist/webview/webview.js`, as a string. */
  scriptUri: string;
  /** `webview.asWebviewUri(...)` of `dist/webview/codicon.css`, as a string. */
  styleUri: string;
}
/** The Content-Security-Policy of the view document. */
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
/** The full HTML document: the codicon stylesheet, a `#root` element and one module script. */
export function buildWebviewHtml({ cspSource, nonce, scriptUri, styleUri }: WebviewHtmlInput): string {
  const csp = escapeAttribute(buildCsp(cspSource, nonce));
  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="UTF-8">',
    `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    `<link rel="stylesheet" href="${escapeAttribute(styleUri)}">`,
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
