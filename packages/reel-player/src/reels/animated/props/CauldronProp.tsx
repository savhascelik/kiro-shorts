// A witch's cauldron over a crackling fire, bubbling with glowing brew and
// steaming. The story number named by `cue.stat` is painted on its belly
// with its unit under it, and the cue's label below.
import { REEL_TOKENS } from "../../tokens";
import { range, svgId } from "../layout";
import { bob, num, wrap } from "../motion";
import { alpha, mix } from "../palette";
import { between, seeded } from "../rng";
import { GlowFilter } from "../sets/GlowFilter";
import { numberSize, shownCount, type PropProps } from "./prop-props";
import { PropLabel } from "./PropLabel";
import { StatUnit } from "./StatUnit";
const FLAMES = [-70, -30, 10, 50] as const;
export function CauldronProp({ frame, palette, value, unit, label, language, seed }: PropProps) {
  const id = svgId("prop-cauldron", palette.persona);
  const next = seeded(`${seed}#brew`);
  const bubbles = range(6).map(() => ({ x: between(next, -110, 110), speed: between(next, 0.8, 1.6), phase: next() * 30 }));
  const brew = mix(palette.accent, "#7dff6a", 0.35);
  const shown = shownCount(frame, value, language);
  const pot = "#1c1f24";
  return (
    <g data-prop="cauldron">
      <defs>
        <GlowFilter id={id} blur={12} />
      </defs>
      {FLAMES.map((x, i) => {
        const height = 60 + Math.abs(Math.sin(frame * 0.5 + i * 1.7)) * 40;
        return (
          <path
            key={x}
            d={`M ${x} 0 Q ${num(x + 4 + bob(frame, 10, 6, i * 0.3))} ${num(-height)} ${x + 20} ${num(-height - 10)} Q ${x + 30} ${num(-height / 2)} ${x + 40} 0 Z`}
            fill={i % 2 === 0 ? "#ff8a2a" : "#ffd85a"}
            opacity={0.9}
          />
        );
      })}
      <path d="M -170 -250 Q -190 -60 -60 -40 L 60 -40 Q 190 -60 170 -250 Z" fill={pot} stroke="#05070a" strokeWidth={6} />
      <ellipse cx={0} cy={-250} rx={176} ry={34} fill="#2a2e36" stroke="#05070a" strokeWidth={6} />
      <ellipse cx={0} cy={-250} rx={150} ry={22} fill={brew} filter={`url(#${id})`} />
      {bubbles.map((bubble, i) => {
        const age = wrap(frame * bubble.speed + bubble.phase, 30);
        return <circle key={i} cx={num(bubble.x)} cy={num(-252 - age * 1.5)} r={num(6 + age / 3)} fill="none" stroke={alpha(brew, 1 - age / 30)} strokeWidth={4} />;
      })}
      {range(3).map((i) => {
        const rise = wrap(frame * 1.2 + i * 40, 120);
        return <ellipse key={`steam${i}`} cx={num(-60 + i * 60 + Math.sin(frame / 20 + i) * 20)} cy={num(-290 - rise)} rx={36} ry={20} fill={alpha("#ffffff", 0.18 * (1 - rise / 120))} />;
      })}
      <text
        data-testid="stat-value"
        x={0}
        y={-140}
        textAnchor="middle"
        fontFamily={REEL_TOKENS.fontUi}
        fontSize={numberSize(shown, 84, 220)}
        fontWeight={900}
        fill={brew}
      >
        {shown}
      </text>
      <StatUnit unit={unit} y={-94} color={REEL_TOKENS.text} />
      <PropLabel text={label} y={34} accent={palette.accent} />
    </g>
  );
}
