// Frame and video config contexts of a mounted composition. `<Player>` and
// `<Thumbnail>` provide both; `<Sequence>` narrows the frame to its local frame.
import { createContext, useContext } from "react";
/** Size, frame rate, and length of the mounted composition. */
export interface VideoConfig {
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
}
/** Current frame; a `<Sequence>` provides its local frame (`frame - from`). */
export const FrameContext = createContext<number>(0);
/** Video config of the enclosing `<Player>` or `<Thumbnail>`; `null` outside one. */
export const VideoConfigContext = createContext<VideoConfig | null>(null);
/** The current frame, local to the innermost `<Sequence>`. */
export function useCurrentFrame(): number {
  return useContext(FrameContext);
}
/** The composition's video config. Throws outside a `<Player>` or `<Thumbnail>`. */
export function useVideoConfig(): VideoConfig {
  const config = useContext(VideoConfigContext);
  if (config === null) throw new Error("useVideoConfig() must be used inside a <Player> or <Thumbnail>");
  return config;
}
