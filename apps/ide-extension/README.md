# Kiro Shorts

Kiro Shorts is a Kiro IDE (and VS Code) extension that records each Kiro prompt as a local episode and plays the change as a vertical 9:16 code reel in a panel beside your code.

This build is a technical spike. It checks that hooks, the recorder, the webview panel and the reel stack work inside the IDE.

## Commands

- **Kiro Shorts: Open Panel** opens the Kiro Shorts panel.
- **Kiro Shorts: Set Up Episode Recording** installs the episode recording hooks.
- **Kiro Shorts: Remove Episode Recording** removes the hooks that Kiro Shorts installed.
- **Kiro Shorts: Run Spike Checks** runs the spike checks and shows the results.

## Privacy

- Everything stays on your machine. Episodes are written to `.kiro/episodes/` in your workspace, which is git-ignored.
- The extension makes no network requests and sends no telemetry.
- Prompt text is passed through secret redaction before it is stored or shown.

## License

MIT
