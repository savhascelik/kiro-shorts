// Public entry of @kiro-shorts/reel-player: the player runtime (src/player/)
// and the reel compositions (src/reels/) shared by the web studio and the
// IDE extension. Consumers import named symbols from the package root only.

// Player runtime
export { useCurrentFrame, useVideoConfig } from "./player/frame-context";
export type { VideoConfig } from "./player/frame-context";
export { interpolate } from "./player/interpolate";
export type { ExtrapolateType, InterpolateOptions } from "./player/interpolate";
export { AbsoluteFill } from "./player/AbsoluteFill";
export type { AbsoluteFillProps } from "./player/AbsoluteFill";
export { Sequence } from "./player/Sequence";
export type { SequenceProps } from "./player/Sequence";
export { activeTrack } from "./player/audio-tracks";
export type { AudioElementLike, AudioTrack } from "./player/audio-tracks";
export { FrameClock } from "./player/frame-clock";
export type { ClockAudio, ClockHost, FrameClockOptions } from "./player/frame-clock";
export { Player } from "./player/Player";
export type {
  PlayerEvent,
  PlayerEventListener,
  PlayerEventType,
  PlayerProps,
  PlayerRef,
} from "./player/Player";
export { Thumbnail } from "./player/Thumbnail";
export type { ThumbnailProps } from "./player/Thumbnail";

// Reel compositions
export * from "./reels/constants";
export { REEL_TOKENS } from "./reels/tokens";
export { ReelComposition } from "./reels/ReelComposition";
export type { ReelInputProps } from "./reels/ReelComposition";
export { reelAudioTracks } from "./reels/reel-audio";
export { SceneView } from "./reels/SceneView";
export type { CodeLook, SceneViewProps } from "./reels/scene-view-props";
export { activeWord, wordSpans } from "./reels/caption-timing";
export type { WordSpan } from "./reels/caption-timing";
export { KaraokeCaption } from "./reels/KaraokeCaption";
export type { KaraokeCaptionProps } from "./reels/KaraokeCaption";
export { WINDOW_DOTS, WindowChrome } from "./reels/WindowChrome";
export { SceneField, SceneShell } from "./reels/SceneShell";
export type { SceneFieldProps, SceneShellProps } from "./reels/SceneShell";
export * from "./reels/scene-styles";
export { preparePlainCodeScene, prepareReelCode } from "./reels/prepare-code";
export type { PositionedLine, PreparedCode, PreparedCodeScene } from "./reels/prepare-code";
export { sceneSlots } from "./reels/scene-timing";
export type { SceneSlot } from "./reels/scene-timing";
export {
  createReelHighlighter,
  ensureGrammars,
  getReelHighlighter,
  GRAMMAR_SET,
  REEL_THEME,
  resolveGrammar,
  TEXT_GRAMMAR,
} from "./reels/highlighter";
export type { GrammarId } from "./reels/highlighter";
export type { HighlighterCore } from "shiki/core";
export { useHighlighter } from "./reels/use-highlighter";
export type { HighlighterState } from "./reels/use-highlighter";
export { AnimatedShot, CODE_CAST_SCALE } from "./reels/animated/AnimatedShot";
export type { AnimatedShotProps } from "./reels/animated/AnimatedShot";
export { cameraTransform } from "./reels/animated/camera";
export { hashString, seeded } from "./reels/animated/rng";
export { PERSONA_STYLES, personaStyle } from "./reels/persona-styles";
export type { PersonaStyle } from "./reels/persona-styles";
export { progressFraction } from "./reels/TaskProgressScene";
export { layoutTokens } from "./reels/code-layout";
export type { LayoutToken, PositionedSegment } from "./reels/code-layout";
export { CodeLineClickContext } from "./reels/code-line-context";
export type { CodeLineClickHandler } from "./reels/code-line-context";
