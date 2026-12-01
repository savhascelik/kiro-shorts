// The shape of a scene script (v1): one shot per storyboard beat. A shot is
// plain data: a set, a camera move, cast, props and effects cues, and an
// optional headline. Numbers on screen come only from `SceneFacts` through a
// prop's `stat`; code appears only as the real redacted scene through the
// `code-window` prop. Frames count from the start of the shot's beat.
import type {
  Action,
  CameraMove,
  CastId,
  EffectKind,
  Entrance,
  Expression,
  Position,
  PropKind,
  SetId,
  Stat,
} from "./vocabulary";
export interface CameraCue {
  move: CameraMove;
  from: number;
  durationInFrames: number;
}
export interface CastCue {
  who: CastId;
  at: Position;
  enter: Entrance;
  action: Action;
  expression: Expression;
  from: number;
}
export interface PropCue {
  kind: PropKind;
  at: Position;
  from: number;
  /** The story number the prop shows; required for stat props, null for the rest. */
  stat: Stat | null;
  label: string | null;
}
export interface EffectCue {
  kind: EffectKind;
  from: number;
  durationInFrames: number;
}
export interface Shot {
  set: SetId;
  camera: CameraCue;
  cast: CastCue[];
  props: PropCue[];
  effects: EffectCue[];
  headline: string | null;
}
export interface SceneScript {
  v: 1;
  /** Seeds the procedural variation of the interpreter (the story id). */
  seed: string;
  shots: Shot[];
}
/** The story numbers a stat prop may show; non-negative integers. */
export interface SceneFacts {
  files: number;
  added: number;
  removed: number;
  steps: number;
  turns: number;
  testsPassed: number;
  testsFailed: number;
}
