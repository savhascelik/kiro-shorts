// One cast cue on stage: the character at its POSITIONS spot, entering with
// its ENTRANCES move from `cue.from`, posed by its action, with squash and
// stretch, blinking and a talk mouth cycle. Each character keeps its own
// persona accent, so it looks the same in every short. A member on the
// right faces left, toward the middle of the stage.
import type { CastCue, CastId, Entrance, Position } from "@kiro-shorts/scene-script";
import { PERSONA_STYLES } from "../../persona-styles";
import { CAST_X, FLOOR_Y, svgId } from "../layout";
import { blink, bob, clamp, easeOutCubic, num, spring, talkCycle } from "../motion";
import type { CharacterProps } from "./character-props";
import { CryptKeeper } from "./CryptKeeper";
import { Ghost } from "./Ghost";
import { Held } from "./Held";
import { MadScientist } from "./MadScientist";
import { isTalking, poseFor } from "./pose";
export interface CastMemberProps {
  cue: CastCue;
  /** Frame local to the beat. */
  frame: number;
  /** Length of the beat; a cue starting at or past it draws nothing. */
  durationInFrames: number;
  /** The script seed (phases the blinking). */
  seed: string;
  /** Size of the character (1 is about 580 px tall). */
  scale: number;
}
/** Frames a `drop` entrance falls before it lands and squashes. */
export const DROP_FRAMES = 12;
/** How far above its spot a `drop` entrance starts, in composition px. */
export const DROP_HEIGHT = 1100;
export interface EntranceState {
  dx: number;
  dy: number;
  scale: number;
  opacity: number;
  squash: number;
}
/** Where a member stands, how big and how visible it is `frame` frames into its entrance. */
export function entranceState(enter: Entrance, frame: number, at: Position): EntranceState {
  const still: EntranceState = { dx: 0, dy: 0, scale: 1, opacity: 1, squash: 1 };
  switch (enter) {
    case "none":
      return still;
    case "walk-in": {
      const t = easeOutCubic(frame / 24);
      const side = at === "right" ? 1 : -1;
      return { ...still, dx: side * (1 - t) * 720, dy: -Math.abs(Math.sin(frame * 0.5)) * 18 * (1 - t) };
    }
    case "pop": {
      const s = Math.max(0, spring(frame, 0));
      const squash = s < 1 ? 1 + 0.25 * (1 - s) : 1 - 0.5 * (s - 1);
      return { ...still, scale: s, squash: clamp(squash, 0.75, 1.25) };
    }
    case "fade":
      return { ...still, opacity: clamp(frame / 15) };
    case "rise": {
      const t = easeOutCubic(frame / 22);
      return { ...still, dy: (1 - t) * 380, opacity: clamp(frame / 10) };
    }
    case "drop": {
      if (frame < DROP_FRAMES) {
        const t = clamp(frame / DROP_FRAMES);
        return { ...still, dy: -(1 - t * t) * DROP_HEIGHT, squash: 1.12, opacity: clamp(frame / 3) };
      }
      const landed = frame - DROP_FRAMES;
      const squash = 1 - 0.28 * Math.exp(-landed * 0.25) * Math.cos(landed * 0.7);
      return { ...still, squash: clamp(squash, 0.72, 1.25) };
    }
  }
}
function Character({ who, ...props }: CharacterProps & { who: CastId }) {
  switch (who) {
    case "crypt-keeper":
      return <CryptKeeper {...props} />;
    case "mad-scientist":
      return <MadScientist {...props} />;
    case "ghost":
      return <Ghost {...props} />;
  }
}
export function CastMember({ cue, frame, durationInFrames, seed, scale }: CastMemberProps) {
  const local = frame - cue.from;
  if (cue.from >= durationInFrames || local < 0) return null;
  const style = PERSONA_STYLES[cue.who];
  const pose = poseFor(cue.action, local);
  const enter = entranceState(cue.enter, local, cue.at);
  const facing = cue.at === "right" ? -1 : 1;
  const hover = cue.who === "ghost" ? -40 + bob(local, 70, 12) : 0;
  const height = (pose.lift + hover) * scale;
  const squash = pose.squash * enter.squash;
  const size = scale * enter.scale;
  const x = CAST_X[cue.at] + enter.dx;
  const y = FLOOR_Y + height + enter.dy;
  const shadow = clamp(1 + height / 400, 0.4, 1);
  return (
    <g data-cast={cue.who} data-action={cue.action} data-entrance={cue.enter} opacity={num(enter.opacity, 3)}>
      <ellipse cx={num(x)} cy={FLOOR_Y} rx={num(120 * scale * shadow * enter.scale)} ry={num(22 * scale * enter.scale)} fill="#000000" opacity={0.35} />
      <g transform={`translate(${num(x)} ${num(y)}) scale(${num((facing * size) / squash, 4)} ${num(size * squash, 4)})`}>
        <Character
          who={cue.who}
          pose={pose}
          expression={cue.expression}
          open={blink(local, `${seed}#${cue.who}`)}
          talk={isTalking(cue.action) ? talkCycle(local) : 0}
          accent={style.accent}
          glow={style.glow}
          frame={local}
          uid={svgId("cast", cue.who)}
          held={<Held action={cue.action} accent={style.accent} frame={local} />}
        />
      </g>
    </g>
  );
}
