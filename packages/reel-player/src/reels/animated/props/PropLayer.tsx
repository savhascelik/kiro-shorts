// The prop layer of an animated shot: the code window (HTML, behind) and
// every other prop cue as SVG at its position, popping in at `cue.from`
// and floating gently. Props sharing a position stack upward. A cue that
// starts at or past the end of the beat draws nothing. Stat props show
// their number with its unit in the short's language.
import type { Scene } from "@kiro-shorts/core-parser";
import type { PropCue, PropKind, SceneFacts } from "@kiro-shorts/scene-script";
import type { PreparedCodeScene } from "../../prepare-code";
import { LAYER_STYLE, PROP_X, PROP_Y, VIEW_BOX } from "../layout";
import { bob, clamp, easeOutBack, num } from "../motion";
import type { Palette } from "../palette";
import { BugProp } from "./BugProp";
import { CauldronProp } from "./CauldronProp";
import { CheckmarkProp } from "./CheckmarkProp";
import { CodeWindowProp } from "./CodeWindowProp";
import { CrystalBallProp } from "./CrystalBallProp";
import { FileStackProp } from "./FileStackProp";
import { propLabel, statValue, type PropProps } from "./prop-props";
import { PumpkinProp } from "./PumpkinProp";
import { ScrollProp } from "./ScrollProp";
import { StatCounterProp } from "./StatCounterProp";
import { statUnit } from "./stat-units";
import { TerminalProp } from "./TerminalProp";
import { TestTubeProp } from "./TestTubeProp";
import { TombstoneProp } from "./TombstoneProp";
/** Height of one level when props share a position. */
export const PROP_STACK_GAP = 320;
export interface PropLayerProps {
  props: readonly PropCue[];
  /** Frame local to the beat. */
  frame: number;
  durationInFrames: number;
  seed: string;
  palette: Palette;
  facts: SceneFacts;
  scene: Scene | null;
  code: PreparedCodeScene | null;
  /** Top of the code window on the canvas. */
  codeTop: number;
  /** The short's language (`en`, `tr`, `es`): units and digit grouping of stat props. Default `en`. */
  language?: string;
}
function SvgProp({ kind, ...props }: PropProps & { kind: Exclude<PropKind, "code-window"> }) {
  switch (kind) {
    case "test-tube":
      return <TestTubeProp {...props} />;
    case "tombstone":
      return <TombstoneProp {...props} />;
    case "file-stack":
      return <FileStackProp {...props} />;
    case "terminal":
      return <TerminalProp {...props} />;
    case "checkmark":
      return <CheckmarkProp {...props} />;
    case "bug":
      return <BugProp {...props} />;
    case "scroll":
      return <ScrollProp {...props} />;
    case "stat-counter":
      return <StatCounterProp {...props} />;
    case "pumpkin":
      return <PumpkinProp {...props} />;
    case "cauldron":
      return <CauldronProp {...props} />;
    case "crystal-ball":
      return <CrystalBallProp {...props} />;
  }
}
/** True when `cue` is on stage at `frame` of a beat of `durationInFrames` frames. */
export function isCueOn(from: number, frame: number, durationInFrames: number): boolean {
  return from < durationInFrames && frame >= from;
}
export function PropLayer({ props, frame, durationInFrames, seed, palette, facts, scene, code, codeTop, language = "en" }: PropLayerProps) {
  const codeCue = props.find((cue) => cue.kind === "code-window");
  const showCode = codeCue !== undefined && isCueOn(codeCue.from, frame, durationInFrames);
  return (
    <>
      {showCode ? (
        <CodeWindowProp
          scene={scene}
          code={code}
          frame={frame - codeCue.from}
          durationInFrames={durationInFrames - codeCue.from}
          palette={palette}
          top={codeTop}
        />
      ) : null}
      <svg data-layer="props" viewBox={VIEW_BOX} style={LAYER_STYLE} aria-hidden="true">
        {props.map((cue, index) => {
          const kind = cue.kind;
          if (kind === "code-window" || !isCueOn(cue.from, frame, durationInFrames)) return null;
          const level = props.slice(0, index).filter((other) => other.at === cue.at && other.kind !== "code-window").length;
          const local = frame - cue.from;
          const grow = easeOutBack(clamp(local / 14));
          const drop = (1 - clamp(local / 14)) * 60;
          const y = PROP_Y - level * PROP_STACK_GAP + drop + bob(local, 80, 6);
          const value = cue.stat === null ? null : statValue(cue.stat, facts);
          return (
            <g key={index} opacity={num(clamp(local / 6), 3)} transform={`translate(${PROP_X[cue.at]} ${num(y)}) scale(${num(grow, 4)})`}>
              <SvgProp
                kind={kind}
                frame={local}
                palette={palette}
                value={value}
                unit={cue.stat === null || value === null ? null : statUnit(cue.stat, value, language)}
                label={propLabel(cue)}
                language={language}
                seed={`${seed}#prop${index}`}
              />
            </g>
          );
        })}
      </svg>
    </>
  );
}
