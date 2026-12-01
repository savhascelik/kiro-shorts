// Every set, cast member x action x expression, prop and effect of the
// animated library draws at frames 0, 15 and 299 without throwing, and the
// same input always gives the same markup.
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import {
  ACTIONS,
  CAST_IDS,
  EFFECT_KINDS,
  ENTRANCES,
  EXPRESSIONS,
  POSITIONS,
  PROP_KINDS,
  SET_IDS,
  STAT_PROPS,
  TRANSITION_EFFECTS,
  type PropKind,
} from "@kiro-shorts/scene-script";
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
      const stat = STAT_PROPS.includes(kind) ? "files" : null;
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
  it("show a grouped number with its unit, and the cue label only in the pill", () => {
    const render = (kind: PropKind, label: string | null, language?: string) => {
      const host = document.createElement("div");
      host.innerHTML = renderToStaticMarkup(
        <PropLayer
          props={[propCue({ kind, stat: "added", label })]}
          frame={30}
          durationInFrames={BEAT}
          seed={SEED}
          palette={PALETTE}
          facts={{ ...FACTS, added: 8677 }}
          scene={null}
          code={null}
          codeTop={80}
          language={language}
        />,
      );
      const text = (selector: string) => host.querySelector(selector)?.textContent ?? null;
      return { value: text('[data-testid="stat-value"]'), unit: text('[data-testid="stat-unit"]'), label: text('[data-testid="prop-label"]') };
    };
    expect(render("tombstone", "Merge")).toEqual({ value: "8,677", unit: "lines added", label: "Merge" });
    expect(render("tombstone", "Merge", "tr")).toEqual({ value: "8.677", unit: "satır eklendi", label: "Merge" });
    expect(render("tombstone", null, "es")).toEqual({ value: "8.677", unit: "líneas añadidas", label: null });
    for (const kind of STAT_PROPS) expect(render(kind, "Merge")).toEqual({ value: "8,677", unit: "lines added", label: "Merge" });
  });
  it("use the singular unit for one", () => {
    const markup = renderToStaticMarkup(
      <PropLayer props={[propCue({ kind: "stat-counter", stat: "files" })]} frame={30} durationInFrames={BEAT} seed={SEED} palette={PALETTE} facts={{ ...FACTS, files: 1 }} scene={null} code={null} codeTop={80} />,
    );
    expect(markup).toContain(">file<");
    expect(markup).not.toContain(">files<");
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
  it("cover the first frame of the shot for transitions, then clear", () => {
    for (const kind of TRANSITION_EFFECTS) {
      const at = (frame: number) => stable(<EffectLayer effects={[effectCue({ kind, durationInFrames: 24 })]} frame={frame} durationInFrames={BEAT} seed={SEED} palette={PALETTE} />);
      expect(at(0)).toContain(`data-effect="${kind}" opacity="1.000"`);
      expect(at(0)).toContain("<rect");
      expect(at(20)).not.toContain("<rect");
    }
    const iris = renderToStaticMarkup(<EffectLayer effects={[effectCue({ kind: "iris" })]} frame={6} durationInFrames={BEAT} seed={SEED} palette={PALETTE} />);
    const id = /mask id="([^"]+)"/.exec(iris)?.[1];
    expect(id).toMatch(/^ks-fx-iris-crypt-keeper-\d+$/);
    expect(iris).toContain(`mask="url(#${id})"`);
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
