// Shared layout of a code Scene: the kind eyebrow, optional title, and a
// rounded dark code card with a path header pill, the line-number gutter, and
// the code area. CodeTransition and PlainCode fill the code area.
// Every value comes from the frame, the Scene, and the prepared code (Requirement 7.2).
import type { ReactNode } from "react";
import type { Scene } from "@kiro-shorts/core-parser";
import { THEME } from "../theme/tokens";
import { CODE_LINE_HEIGHT, REEL_PADDING, TAB_WIDTH } from "./constants";
import { codeFontSize } from "./code-font";
import { CodeGutter, gutterColumns } from "./CodeGutter";
import type { PreparedCodeScene } from "./prepare-code";
import { eyebrowStyle, fadeIn, KIND_ACCENT, KIND_EYEBROW, titleStyle } from "./scene-styles";

export interface CodeCardProps {
  scene: Scene;
  frame: number;
  code: PreparedCodeScene;
  /** Progress used by the gutter crossfade, in [0, 1]. */
  gutterProgress: number;
  /** Code area contents (positioned token spans or a plain `<pre>`). */
  children: ReactNode;
}

const ACCENT = KIND_ACCENT.code;
/** Horizontal inset of root + card body, matching codeFontSize's REEL_PADDING budget. */
const SIDE_INSET = REEL_PADDING / 2;

function Dot({ color }: { color: string }) {
  return <span style={{ width: 18, height: 18, borderRadius: "50%", background: color }} />;
}

/** Card header: decorative window dots, the path pill, and the grammar label. */
function CardHeader({ path, lang }: { path: string | undefined; lang: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 18,
        padding: `18px ${SIDE_INSET}px`,
        background: THEME.surface,
        borderBottom: `2px solid ${THEME.border}`,
      }}
    >
      <span aria-hidden="true" style={{ display: "flex", gap: 10, flex: "none" }}>
        <Dot color={THEME.danger} />
        <Dot color={THEME.accent} />
        <Dot color={THEME.focus} />
      </span>
      {path !== undefined ? (
        <code
          data-testid="code-path"
          style={{
            minWidth: 0,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "pre",
            padding: "8px 20px",
            borderRadius: THEME.radiusPill,
            border: `2px solid ${THEME.border}`,
            background: THEME.surfaceRaised,
            color: THEME.text,
            fontFamily: THEME.fontMono,
            fontSize: 28,
          }}
        >
          {path}
        </code>
      ) : null}
      <span
        style={{
          marginLeft: "auto",
          flex: "none",
          color: THEME.textMuted,
          fontSize: 24,
          fontWeight: 700,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
        }}
      >
        {lang}
      </span>
    </div>
  );
}

/** Root layout of a code Scene. */
export function CodeCard({ scene, frame, code, gutterProgress, children }: CodeCardProps) {
  const columns = gutterColumns(code.before, code.after);
  const fontSize = codeFontSize(code.maxColumns, code.maxLines, columns);
  const opacity = fadeIn(frame);
  const areaHeight = `${Math.max(code.maxLines, 1) * CODE_LINE_HEIGHT}em`;
  return (
    <div
      data-scene-kind="code"
      data-code-kind={code.kind}
      style={{
        position: "absolute",
        inset: 0,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 28,
        padding: `${REEL_PADDING * 2}px ${SIDE_INSET}px ${REEL_PADDING * 4}px`,
        overflow: "hidden",
        color: THEME.text,
        fontFamily: THEME.fontUi,
        background: `radial-gradient(120% 60% at 0% 0%, ${ACCENT}2e 0%, ${THEME.bg} 60%)`,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 24, flex: "none", opacity }}>
        <p style={{ ...eyebrowStyle(ACCENT), marginLeft: SIDE_INSET }}>{KIND_EYEBROW.code}</p>
        {scene.title !== undefined ? (
          <h2 style={{ ...titleStyle(ACCENT), marginLeft: SIDE_INSET, fontSize: 52 }}>
            {scene.title}
          </h2>
        ) : null}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          flex: "0 1 auto",
          overflow: "hidden",
          borderRadius: 28,
          border: `2px solid ${THEME.border}`,
          background: code.bg ?? THEME.codeBg,
          boxShadow: "0 24px 64px rgba(0, 0, 0, 0.5)",
          opacity,
        }}
      >
        <CardHeader path={scene.path} lang={code.lang} />
        <div
          style={{
            display: "flex",
            minHeight: 0,
            overflow: "hidden",
            padding: `24px ${SIDE_INSET - 2}px`,
            fontFamily: THEME.fontMono,
            fontSize: `${fontSize}px`,
            lineHeight: CODE_LINE_HEIGHT,
          }}
        >
          <div style={{ display: "flex", height: areaHeight, flex: "none" }}>
            <CodeGutter
              before={code.before}
              after={code.after}
              progress={gutterProgress}
              columns={columns}
            />
          </div>
          <div
            data-testid="code-area"
            style={{
              position: "relative",
              flex: "1 1 auto",
              minWidth: 0,
              height: areaHeight,
              overflow: "hidden",
              whiteSpace: "pre",
              tabSize: TAB_WIDTH,
              color: THEME.text,
            }}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
