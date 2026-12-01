// Every set, cast member x action x expression, prop and effect of the
// animated library draws at frames 0, 15 and 299 without throwing, and the
// same input always gives the same markup.
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { ACTIONS, CAST_IDS, EFFECT_KINDS, ENTRANCES, EXPRESSIONS, POSITIONS, PROP_KINDS, SET_IDS } from "@kiro-shorts/scene-script";
import { CastMember } from "../../../src/reels/animated/cast/CastMember";
import { EffectLayer } from "../../../src/reels/animated/effects/EffectLayer";
import { paletteOf } from "../../../src/reels/animated/palette";
import { PropLayer } from "../../../src/reels/animated/props/PropLayer";
import { SetLayer } from "../../../src/reels/animated/sets/SetLayer";
import { BEAT, castCue, effectCue, FACTS, FRAMES, propCue, SCENE, SEED } from "./animated-fixtures";
const PALETTE = paletteOf("crypt-keeper");
/** Markup of `element`, checked to be identical on a second render. */
function stable(element: ReactElement): string {
  const markup = renderToStaticMarkup(element);
  expect(renderToStaticMarkup(element)).toBe(markup);
  return markup;
}
describe("sets", () => {
  it("draw every SET_IDS value for every narrator", () => {
    for (const set of SET_IDS) {
      for (const narrator of CAST_IDS) {
        for (const frame of FRAMES) {
          const markup = stable(<SetLayer set={set} frame={frame} palette={paletteOf(narrator)} seed={SEED} />);
          expect(markup).toContain(`data-set="${set}"`);
          expect(markup).not.toContain("NaN");
        }
      }
    }
  });
  it("move with the frame", () => {
    for (const set of SET_IDS) {
      const at = (frame: number) => renderToStaticMarkup(<SetLayer set={set} frame={frame} palette={PALETTE} seed={SEED} />);
      expect(at(0)).not.toBe(at(15));
    }
  });
});
describe("cast", () => {
  it("draws every cast member with every action and expression", () => {
    for (const who of CAST_IDS) {
      for (const action of ACTIONS) {
        for (const expression of EXPRESSIONS) {
          for (const frame of FRAMES) {
            const cue = castCue({ who, action, expression, enter: "none" });
            const markup = stable(
              <svg>
                <CastMember cue={cue} frame={frame} durationInFrames={BEAT} seed={SEED} scale={1} />
              </svg>,
            );
            expect(markup).toContain(`data-character="${who}"`);
            expect(markup).toContain(`data-expression="${expression}"`);
            expect(markup).not.toContain("NaN");
          }
        }
      }
    }
  });
  it("draws every entrance at every position", () => {
    for (const enter of ENTRANCES) {
      for (const at of POSITIONS) {
        for (const frame of FRAMES) {
          const markup = stable(
            <svg>
              <CastMember cue={castCue({ enter, at })} frame={frame} durationInFrames={BEAT} seed={SEED} scale={1} />
            </svg>,
          );
          expect(markup).toContain(`data-entrance="${enter}"`);
          expect(markup).not.toContain("NaN");
        }
      }
    }
  });
  it("draws nothing before its cue or when the cue starts past the beat", () => {
    const late = castCue({ from: 40 });
    expect(renderToStaticMarkup(<svg><CastMember cue={late} frame={20} durationInFrames={BEAT} seed={SEED} scale={1} /></svg>)).not.toContain("data-cast");
    expect(renderToStaticMarkup(<svg><CastMember cue={late} frame={60} durationInFrames={40} seed={SEED} scale={1} /></svg>)).not.toContain("data-cast");
  });
});
describe("props", () => {
  it("draw every PROP_KINDS value", () => {
    for (const kind of PROP_KINDS) {
      const stat = kind === "stat-counter" || kind === "file-stack" || kind === "test-tube" || kind === "tombstone" ? "files" : null;
      for (const frame of FRAMES) {
        const markup = stable(
          <PropLayer
            props={[propCue({ kind, stat })]}
            frame={frame}
            durationInFrames={BEAT}
            seed={SEED}
            palette={PALETTE}
            facts={FACTS}
            scene={SCENE}
            code={null}
            codeTop={80}
          />,
        );
        expect(markup).toContain(`data-prop="${kind}"`);
        expect(markup).not.toContain("NaN");
      }
    }
  });
  it("label stat props with the stat name unless the cue has a label", () => {
    const render = (label: string | null) =>
      renderToStaticMarkup(
        <PropLayer props={[propCue({ kind: "stat-counter", stat: "added", label })]} frame={30} durationInFrames={BEAT} seed={SEED} palette={PALETTE} facts={FACTS} scene={null} code={null} codeTop={80} />,
      );
    expect(render(null)).toContain("lines added");
    expect(render("New lines")).toContain("New lines");
  });
});
describe("effects", () => {
  it("draw every EFFECT_KINDS value while active", () => {
    for (const kind of EFFECT_KINDS) {
      for (const frame of FRAMES.filter((f) => f > 0 && f < BEAT)) {
        const markup = stable(<EffectLayer effects={[effectCue({ kind })]} frame={frame} durationInFrames={BEAT} seed={SEED} palette={PALETTE} />);
        expect(markup).toContain(`data-effect="${kind}"`);
        expect(markup).not.toContain("NaN");
      }
      expect(() => renderToStaticMarkup(<EffectLayer effects={[effectCue({ kind })]} frame={0} durationInFrames={BEAT} seed={SEED} palette={PALETTE} />)).not.toThrow();
    }
  });
  it("end with the cue, clamped to the beat", () => {
    const cue = effectCue({ kind: "confetti", from: 10, durationInFrames: 50 });
    const at = (frame: number, beat = BEAT) =>
      renderToStaticMarkup(<EffectLayer effects={[cue]} frame={frame} durationInFrames={beat} seed={SEED} palette={PALETTE} />);
    expect(at(5)).not.toContain("data-effect");
    expect(at(30)).toContain("data-effect");
    expect(at(60)).not.toContain("data-effect");
    expect(at(20, 10)).not.toContain("data-effect");
  });
});
