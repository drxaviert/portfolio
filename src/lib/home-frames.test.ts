import { describe, expect, it } from "vitest";
import { BP } from "./breakpoints";
import {
  FRAMES,
  FRAME_GAP,
  MOBILE_STACK,
  NAV_H,
  TIER_OFF_ATTR,
  frameAt,
  frameGeometry,
  homeFitAt,
  homeFitExpr,
  homeFramesCss,
  shortFrameAt,
} from "./home-frames";

const FIT_MIN = 0.89;
const byId = (id: string) => FRAMES.find((frame) => frame.id === id)!;

describe("home frame set", () => {
  it("is ascending and starts only on site breakpoints", () => {
    const starts = FRAMES.map((frame) => frame.minWidth);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(starts).toEqual([BP.md, BP.lg, BP.xl]);
  });

  it("keeps the shipped tablet and desktop geometry through the table", () => {
    // 852 = 48 inset + 220 + 12 + 560 + 12; the frame is 768 x 964.
    expect(frameGeometry(byId("tablet"))).toMatchObject({
      columnW: 704,
      slotTop: 852,
      contentH: 868,
      designH: 964,
    });
    // 776 = 60 inset + 276 + 12 + 416 + 12; 910 is the fit artboard.
    expect(frameGeometry(byId("desktop"))).toMatchObject({
      columnW: 1136,
      slotTop: 776,
      contentH: 780,
      designH: 910,
    });
  });

  it("derives the laptop frame from the desktop composition", () => {
    const laptop = byId("laptop");
    const desktop = byId("desktop");
    const g = frameGeometry(laptop);
    expect(g).toMatchObject({ columnW: 1056, designH: 824, slotTop: 712 });
    // Same hierarchy and proportions as the desktop frame, within a pixel of
    // rounding: the featured slot keeps the card's aspect ratio.
    const aspect = (f: typeof laptop) => f.band.cols[0] / f.band.h;
    expect(Math.abs(aspect(laptop) - aspect(desktop))).toBeLessThan(0.02);
    const topBand = (f: typeof laptop) => f.card.h / (f.band.h + f.card.h);
    expect(Math.abs(topBand(laptop) - topBand(desktop))).toBeLessThan(0.02);
  });

  it("fills every column exactly: slots plus three gutters", () => {
    for (const frame of FRAMES) {
      const { columnW } = frameGeometry(frame);
      const slots = frame.band.cols.reduce((sum, c) => sum + c, 0);
      expect(slots + 3 * FRAME_GAP, frame.id).toBe(columnW);
    }
  });

  it("holds the floor at each frame's own start without a width cap", () => {
    // The tablet and laptop artboards are narrow enough that width alone
    // (minWidth / designW) never drops below --fit-min; only the 1440 desktop
    // frame relies on the width cap (0.889 at 1280).
    for (const id of ["tablet", "laptop"]) {
      const frame = byId(id);
      expect(frame.minWidth / frame.designW, id).toBeGreaterThanOrEqual(
        FIT_MIN,
      );
    }
    expect(byId("desktop").minWidth / byId("desktop").designW).toBeLessThan(
      FIT_MIN,
    );
  });

  it("never overflows horizontally at any width, even at a raised floor", () => {
    for (let vw = BP.md; vw <= 2560; vw += 7) {
      const frame = frameAt(vw)!;
      for (const vh of [500, 600, 768, 900, 1400]) {
        for (const floor of [0.89, 1]) {
          const fit = homeFitAt(frame, vw, vh, floor);
          expect(
            frame.designW * fit,
            `${vw}x${vh}@${floor}`,
          ).toBeLessThanOrEqual(vw + 1e-6);
        }
      }
    }
  });

  it("caps the fit at 1: compositions centre and never grow (pf-5lp.36)", () => {
    // Never above 1 at any size; exactly 1 once the window holds the artboard.
    // (1600x900 is 0.989: the 910px artboard, not the width, is what binds.)
    for (const vw of [1600, 1920, 2560, 3840]) {
      for (const vh of [600, 900, 1080, 1440, 2160]) {
        const fit = homeFitAt(frameAt(vw)!, vw, vh);
        expect(fit).toBeLessThanOrEqual(1);
        if (vh >= 910) expect(fit).toBe(1);
      }
    }
  });

  it("never lets the fit fall under the floor except by the width cap", () => {
    for (let vw = BP.md; vw <= 1920; vw += 13) {
      const frame = frameAt(vw)!;
      for (const vh of [400, 600, 768, 900, 1200]) {
        const fit = homeFitAt(frame, vw, vh);
        const widthRatio = vw / frame.designW;
        expect(fit).toBeGreaterThanOrEqual(
          Math.min(FIT_MIN, widthRatio) - 1e-9,
        );
      }
    }
  });

  it("picks the frame the media blocks pick", () => {
    expect(frameAt(767)).toBeUndefined();
    expect(frameAt(768)?.id).toBe("tablet");
    expect(frameAt(1023)?.id).toBe("tablet");
    expect(frameAt(1024)?.id).toBe("laptop");
    expect(frameAt(1279)?.id).toBe("laptop");
    expect(frameAt(1280)?.id).toBe("desktop");
    expect(frameAt(3000)?.id).toBe("desktop");
  });
});

describe("generated frame css", () => {
  const css = homeFramesCss();

  it("emits one media block per frame, ascending, with no max-width", () => {
    const starts = [...css.matchAll(/@media \(min-width: (\d+)px\) \{/g)].map(
      (m) => Number(m[1]),
    );
    expect(starts).toEqual(FRAMES.map((f) => f.minWidth));
    expect(css).not.toMatch(/@media[^{]*max-width/);
  });

  it("derives each dock slot from the frame (top, left, width)", () => {
    // Above the band: the top cards and two gaps; centred, less the nav.
    const top = (above: number) =>
      `top: max(calc(var(--home-pad-y) + ${above}px + var(--home-band-h)), calc(50dvh / var(--home-fit) + (${above - NAV_H}px + var(--home-band-h)) / 2));`;
    expect(css).toContain(top(244));
    expect(css).toContain(top(280));
    expect(css).toContain(top(300));
    expect(css).toContain("left: max(32px, calc(50% - 352px));");
    expect(css).toContain("width: min(704px, 100% - 64px);");
    expect(css).toContain("left: max(32px, calc(50% - 568px));");
    expect(css).toContain("left: max(32px, calc(50% - 528px));");
    expect(css).toContain("width: min(1056px, 100% - 64px);");
  });

  it("floors the dock at the column inset (padX), not the block padding", () => {
    for (const frame of FRAMES) {
      const g = frameGeometry(frame);
      expect(g.columnInset).toBe(frame.padX);
      expect(css).toContain(
        `left: max(${g.columnInset}px, calc(50% - ${g.columnW / 2}px));`,
      );
    }
    // Desktop: the old rule floored at the 60px block pad; that floor is only
    // reachable below 1256px, so 1280+ renders the same dock.
    const desktop = frameGeometry(FRAMES[FRAMES.length - 1]);
    expect(desktop.columnInset).toBe(32);
    expect(desktop.columnW).toBe(1136);
  });

  it("slots the dock where the nav slot sits: padding + everything above", () => {
    for (const frame of FRAMES) {
      const g = frameGeometry(frame);
      const above = frame.card.h + FRAME_GAP + frame.band.h + FRAME_GAP;
      expect(g.slotTop).toBe(frame.padY + above);
      expect(g.contentH).toBe(above + NAV_H);
    }
  });

  // pf-h2p.81: the centred column is painted while the HTML still arrives, so
  // it must know its whole height; at 4px a step the sum is the composed one.
  it("gives the column its whole height at every width", () => {
    const step = 4;
    const nav = `var(--spacing) * ${(FRAME_GAP + NAV_H) / step}`;
    for (const { card, band } of FRAMES) {
      const gap = `var(--spacing) * ${FRAME_GAP / step}`;
      expect(css).toContain(
        `--home-column-h: calc(${card.h}px + ${gap} + var(--home-band-h) + ${nav});`,
      );
      expect(css).toContain(`--home-band-h: ${band.h}px;`);
    }
    expect(css).toContain(
      `--home-column-h: calc(var(--home-stack-h) + ${nav});`,
    );
    // What the phone reserves is that same nav and gap plus 16px a side.
    expect(MOBILE_STACK.reserve).toBe(FRAME_GAP + NAV_H + 32);
  });

  it("writes the fit with the floor token and the width cap", () => {
    for (const frame of FRAMES) {
      expect(css).toContain(`--home-fit: ${homeFitExpr(frame)};`);
    }
    expect(css.match(/var\(--fit-min\)/g)).toHaveLength(FRAMES.length);
  });

  it("has no dev toggle in the production output", () => {
    expect(css).not.toContain(TIER_OFF_ATTR);
    expect(css).not.toContain(":where(");
  });

  it("gates only the laptop frame in development, at zero specificity", () => {
    const dev = homeFramesCss({ dev: true });
    expect(dev).toContain(`html[${TIER_OFF_ATTR}="off"]`);
    // On the laptop rules only: three in its frame block, one short-window.
    expect(dev.match(new RegExp(`${TIER_OFF_ATTR}`, "g"))).toHaveLength(4);
    expect(dev).toContain(":not(:where(");
  });
});

describe("short desktop windows (pf-h2p.72)", () => {
  const sizes = [
    [1280, 632],
    [1280, 720],
    [1366, 657],
    [1536, 730],
    [1024, 600],
  ] as const;

  it("keeps the nav above the fold without going under the floor", () => {
    for (const [vw, vh] of sizes) {
      const { fit, navBottom } = shortFrameAt(frameAt(vw)!, vw, vh);
      expect(navBottom, `${vw}x${vh}`).toBeLessThanOrEqual(vh);
      expect(fit, `${vw}x${vh}`).toBeGreaterThanOrEqual(
        Math.min(FIT_MIN, vw / frameAt(vw)!.designW),
      );
    }
  });

  it("leaves 1440x900 and taller as composed", () => {
    for (const vh of [900, 1080, 1440]) {
      const frame = byId("desktop");
      expect(shortFrameAt(frame, 1440, vh)).toMatchObject({
        padY: frame.padY,
        bandH: frame.band.h,
      });
    }
  });

  it("flexes only off the phone nav", () => {
    const css = homeFramesCss();
    expect(css).toContain("(min-width: 1280px) and (min-height: 500.02px)");
  });
});
