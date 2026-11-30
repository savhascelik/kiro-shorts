// Audio tracks of a `<Player>`: one clip per frame slot. Pure.
/** One audio clip that plays from frame `from` for `durationInFrames` frames. */
export interface AudioTrack {
  /** Same-origin URL of the clip. */
  src: string;
  from: number;
  durationInFrames: number;
}
/** The parts of an `<audio>` element the frame clock uses. */
export interface AudioElementLike {
  currentTime: number;
  muted: boolean;
  readonly paused: boolean;
  readonly ended: boolean;
  play(): Promise<void> | void;
  pause(): void;
}
/** Whether `frame` lies inside the track's slot. */
export function inTrack(track: AudioTrack, frame: number): boolean {
  return frame >= track.from && frame < track.from + track.durationInFrames;
}
/** The first track whose slot contains `frame`, if any. */
export function activeTrack<T extends AudioTrack>(tracks: readonly T[], frame: number): T | undefined {
  return tracks.find((track) => inTrack(track, frame));
}
