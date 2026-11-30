// Shared frame of every non-code Scene_View: the full-bleed root, the kind
// eyebrow, the optional title, and the frame-driven fade-in. Scene views pass
// their remaining fields as children. Absent titles render no heading
// (Requirement 7.11).
import type { ReactNode } from "react";
import type { SceneKind } from "@kiro-shorts/core-parser";
import {
  enterStyle,
  eyebrowStyle,
  FIELD_LABEL,
  FIELD_VALUE,
  KIND_ACCENT,
  KIND_EYEBROW,
  sceneRootStyle,
  titleStyle,
} from "./scene-styles";

export interface SceneShellProps {
  kind: SceneKind;
  frame: number;
  title?: string | undefined;
  /** Eyebrow text; defaults to the kind's eyebrow. */
  label?: string | undefined;
  /** Eyebrow and title rule colour; defaults to the kind's accent. */
  accent?: string | undefined;
  children?: ReactNode;
}

/** Root layout shared by the non-code Scene_Views. */
export function SceneShell({ kind, frame, title, label, accent, children }: SceneShellProps) {
  const color = accent ?? KIND_ACCENT[kind];
  return (
    <div data-scene-kind={kind} style={sceneRootStyle()}>
      <div style={enterStyle(frame)}>
        <p style={eyebrowStyle(color)}>{label ?? KIND_EYEBROW[kind]}</p>
        {title !== undefined ? <h2 style={titleStyle(color)}>{title}</h2> : null}
        {children}
      </div>
    </div>
  );
}

export interface SceneFieldProps {
  label: string;
  children: ReactNode;
}

/** One labeled field row inside a card (label above, value below). */
export function SceneField({ label, children }: SceneFieldProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <dt style={FIELD_LABEL}>{label}</dt>
      <dd style={{ ...FIELD_VALUE, marginInlineStart: 0 }}>{children}</dd>
    </div>
  );
}
