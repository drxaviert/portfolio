import { BP } from "./breakpoints";

/**
 * The home frame set (pf-5lp.35): the ONE place the home composition's frames
 * are written. A frame is a composed artboard that the page picks by viewport
 * width, scales by `--home-fit`, and keeps whole: the dock sits in its
 * composed slot, so it never moves relative to the cards and nothing overlaps.
 *
 * Everything per-frame is generated from this data by `homeFramesCss()`, which
 * the root layout inlines in <head>:
 *   frame selection       one `@media (min-width)` block per frame; later
 *                         (wider) frames override earlier ones, so there are
 *                         no max-width ranges to keep in step
 *   --home-fit            width- and height-driven, floored, width-capped
 *   card size             --card-w / --card-h (now-playing, tracker, art stage)
 *   card band             --home-band-h, --home-cols (the carousel's columns)
 *   column                --home-column-h, its whole height (also on a phone)
 *   short windows         --home-pad-y and --home-band-h give way to the
 *                         window's height (frames with a `minBandH`)
 *   frame box + hairlines [data-home-frame] size, padding and line positions
 *   dock slot             .wd-nav-dock[data-nav-state="home"] zoom/top/left/width
 *   edge blur             height, peak and margin follow the frame's column
 *
 * To add a frame: add one row to FRAMES (minWidth must be a BP value). No CSS,
 * test or doc table changes except the new row in spacing-layout.md.
 *
 * CSS cannot read a token in @media, which is why this is generated rather
 * than hand-written: the px values come from one place.
 */

/** Vertical gap between the home column's bands, and the dock's slot height. */
export const FRAME_GAP = 12;
export const NAV_H = 64;

/**
 * Short desktop windows (pf-h2p.72). --home-fit stops at --fit-min, so below
 * about 810px of height the artboard no longer fits and the nav fell below the
 * fold. Instead of shrinking text past the floor, the frame gives up height:
 * first its block padding (down to this), then the card band (down to the
 * frame's `minBandH`). The dock stays in its composed slot, 12px under the
 * cards (pf-5lp.33); below the minimum the page scrolls as before.
 */
export const SHORT_PAD_Y = 16;
/** Only where the nav rides in the composition, not on a phone on its side. */
export const SHORT_MIN_VH = "500.02px";

/**
 * The home column's whole height, as CSS: `above` (everything over the nav),
 * the gap and the nav slot. The column is centred, and a browser may paint it
 * while the HTML is still arriving: short of its nav slot it stood 38px low and
 * then jumped up, at every width (pf-h2p.81). With this as its min-height it is
 * complete from its first tag. The gap and the nav are written the way the
 * column's own classes are (gap-3, h-16), so the sum still holds when the
 * reader's text size changes the rem.
 */
const columnH = (above: string) =>
  `calc(${above} + var(--spacing) * ${(FRAME_GAP + NAV_H) / 4})`;

export type HomeFrame = {
  id: string;
  /** The viewport width where this frame starts (a BP value). */
  minWidth: number;
  /** The artboard's width: the width ratio of --home-fit divides by this. */
  designW: number;
  /**
   * The artboard's height. Omit it for a fixed box frame: it is then derived as
   * the column plus the block padding. A fluid frame (the 1440 desktop one,
   * which stretches to the viewport and centres a 910px ink frame) states it.
   */
  designH?: number;
  /** The frame element's inline / block padding. */
  padX: number;
  padY: number;
  /**
   * box: the frame is a fixed designW-wide box (centred, scaled as one unit).
   * fluid: the frame fills the viewport up to `maxWidth` and the ink frame is
   * centred in it (the original desktop frame).
   */
  kind: "box" | "fluid";
  /** Fluid frames only: the frame element's max width (design 1200 of 1440). */
  maxWidth?: number;
  /** The now-playing / tracker / art-stage card. */
  card: { w: number; h: number };
  /** The card band: its height and the four carousel slot widths (px). */
  band: { h: number; cols: readonly [number, number, number, number] };
  /** The shortest the band gets on a short window. Omit to keep it fixed. */
  minBandH?: number;
};

/**
 * Ascending by minWidth. Every width is design px at fit 1.
 *
 * tablet  768 x 964: 704 column, 220 cards, a tall 560 band (the portrait
 *         Home / Dawn / 768 design).
 * laptop  1120 x 824: the desktop composition cut down by 0.93 (1056 column,
 *         256 cards, a 384 band, slots 698/167/77/78 = 753/180/83/84 scaled to
 *         the 1020 of slot width that is left after three gutters). 1120 is the
 *         widest artboard that holds the floor at the frame's own minWidth:
 *         1024 / 1120 = 0.914 >= --fit-min, so it needs no width cap.
 * desktop 1440 x 910: the Figma frame (1136 column, 275x276 cards, 416 band).
 */
export const FRAMES: readonly HomeFrame[] = [
  {
    id: "tablet",
    minWidth: BP.md,
    designW: 768,
    padX: 32,
    padY: 48,
    kind: "box",
    card: { w: 220, h: 220 },
    band: { h: 560, cols: [444, 120, 52, 52] },
  },
  {
    id: "laptop",
    minWidth: BP.lg,
    designW: 1120,
    padX: 32,
    padY: 48,
    kind: "box",
    card: { w: 256, h: 256 },
    band: { h: 384, cols: [698, 167, 77, 78] },
    minBandH: 260,
  },
  {
    id: "desktop",
    minWidth: BP.xl,
    designW: 1440,
    designH: 910,
    padX: 32,
    padY: 60,
    kind: "fluid",
    maxWidth: 1200,
    card: { w: 275, h: 276 },
    band: { h: 416, cols: [753, 180, 83, 84] },
    minBandH: 260,
  },
];

/**
 * The phone stack (below md, pf-3x9.137): the carousel's vertical run. The main
 * card sits at the bottom with two smaller cards stacked above it, in the same
 * 753:180:83 ratios as the desktop band's first three columns, scaled to the
 * stack's length with the same 12px gaps. Unlike the frames above it is not a
 * scaled artboard: the cards take the container's width, so it only needs a
 * length, which follows the viewport height and is clamped:
 *
 *   length = clamp(minH, 100dvh - reserve, maxH)
 *
 * `reserve` is what the rest of a phone page takes now that the top band is
 * md and up only: the 16px page padding twice, the nav slot (64) and the one
 * 12px gap above it, plus the safe area top and bottom (viewport-fit=cover:
 * the frame pads by them, globals.css; 0 off a notched phone). The stack fills the rest of the screen, like the desktop
 * band: at 390x844 it is 736 (main 528, then 126 and 58); at 667 high it is
 * 559; a landscape phone holds the 360 floor and the page scrolls.
 */
export const MOBILE_STACK = {
  slots: 3,
  /** Slot weights, bottom (main) first. */
  cols: [753, 180, 83] as const,
  minH: 360,
  maxH: 900,
  reserve: 108,
};

/** The stack's custom properties; the carousel's vertical row reads only these. */
export function mobileStackCss(): string {
  const { cols, minH, maxH, reserve } = MOBILE_STACK;
  return `html:root {
  --home-stack-h: clamp(${px(minH)}, calc(100dvh - ${px(reserve)} - var(--safe-top, 0px) - var(--safe-bottom, 0px)), ${px(maxH)});
  --home-column-h: ${columnH("var(--home-stack-h)")};
  --home-s0: ${cols[0]};
  --home-s1: ${cols[1]};
  --home-s2: ${cols[2]};
}`;
}

/** Dev compare toggle: `?tier1024=off` sets this attribute on <html>. */
export const TIER_OFF_ATTR = "data-tier1024";
/** The frame the toggle turns off (falls back to the one below it). */
export const TOGGLED_FRAME_ID = "laptop";

export type FrameGeometry = {
  /** The home column's width: the frame less its inline padding. */
  columnW: number;
  /**
   * The column's inset from the frame's inline edge, which is the dock's floor
   * from the viewport edge: the dock aligns to the column, so this is the
   * frame's inline padding (padX), never its block padding (the old desktop
   * rule reused the 60px block pad here; it only mattered below 1256px).
   */
  columnInset: number;
  /** Everything above the nav: card band, band, and the two gaps. */
  slotOffset: number;
  /** The column's height: top band, band, nav and the two gaps. */
  contentH: number;
  /** The artboard height --home-fit divides the viewport height by. */
  designH: number;
  /** The dock slot's top inside the frame when it starts at the page top. */
  slotTop: number;
};

export function frameGeometry(frame: HomeFrame): FrameGeometry {
  const slotOffset = frame.card.h + FRAME_GAP + frame.band.h + FRAME_GAP;
  const contentH = slotOffset + NAV_H;
  return {
    columnW:
      (frame.kind === "fluid"
        ? (frame.maxWidth ?? frame.designW)
        : frame.designW) -
      2 * frame.padX,
    columnInset: frame.padX,
    slotOffset,
    contentH,
    designH: frame.designH ?? contentH + 2 * frame.padY,
    slotTop: frame.padY + slotOffset,
  };
}

/**
 * The width ratio, 100vw / W, as a unitless number: plain CSS cannot divide two
 * lengths, so this is the tan(atan2()) trick faux-ui.css uses.
 */
const ratio = (axis: "100vw" | "100dvh", px: number) =>
  `tan(atan2(${axis}, ${px}px))`;

/**
 * fit = min( max(--fit-min, min(1, W ratio, H ratio)), W ratio ).
 * The floor protects text; the outer width cap means a frame whose artboard is
 * wider than minWidth / --fit-min (the 1440 desktop one: 0.889 at 1280) still
 * never overflows horizontally, even when the floor is raised in dev.
 */
export function homeFitExpr(frame: HomeFrame): string {
  const { designH } = frameGeometry(frame);
  const w = ratio("100vw", frame.designW);
  const h = ratio("100dvh", designH);
  return `min(max(var(--fit-min), min(1, ${w}, ${h})), ${w})`;
}

/** The numeric fit, for tests and the doc's measurement table. */
export function homeFitAt(
  frame: HomeFrame,
  vw: number,
  vh: number,
  fitMin = 0.89,
): number {
  const { designH } = frameGeometry(frame);
  const w = vw / frame.designW;
  const h = vh / designH;
  return Math.min(Math.max(fitMin, Math.min(1, w, h)), w);
}

/** The frame that applies at a viewport width (desktop widths only). */
export function frameAt(
  width: number,
  frames: readonly HomeFrame[] = FRAMES,
): HomeFrame | undefined {
  let found: HomeFrame | undefined;
  for (const frame of frames) if (width >= frame.minWidth) found = frame;
  return found;
}

/** The column's height without the card band: top cards, two gaps and the nav. */
const fixedH = (frame: HomeFrame) => frame.card.h + 2 * FRAME_GAP + NAV_H;

/**
 * The numeric short-window geometry (design px at the frame's fit), mirroring
 * the CSS, for tests and the doc's table. `navBottom` is painted px from the
 * top of a window at least as tall as the column.
 */
export function shortFrameAt(
  frame: HomeFrame,
  vw: number,
  vh: number,
  fitMin = 0.89,
) {
  const fit = homeFitAt(frame, vw, vh, fitMin);
  const avail = vh / fit;
  const clamp = (lo: number, v: number, hi: number) =>
    Math.max(lo, Math.min(v, hi));
  const flex = frame.minBandH !== undefined;
  const bandH = flex
    ? clamp(
        frame.minBandH!,
        avail - fixedH(frame) - 2 * SHORT_PAD_Y,
        frame.band.h,
      )
    : frame.band.h;
  const contentH = fixedH(frame) + bandH;
  const padY = flex
    ? clamp(SHORT_PAD_Y, (avail - contentH) / 2, frame.padY)
    : frame.padY;
  // The column centres in the frame, which is at least the window's height.
  const top = Math.max(padY, (avail - contentH) / 2);
  return { fit, padY, bandH, navBottom: (top + contentH) * fit };
}

const px = (n: number) => `${n}px`;

function frameBlock(frame: HomeFrame, gate: string): string {
  const g = frameGeometry(frame);
  const [c0, c1, c2, c3] = frame.band.cols;
  const fit = "var(--home-fit)";
  // html:root outranks the plain :root defaults in globals.css whatever the
  // stylesheet order, so the frame never depends on where this <style> lands.
  const root = `html:root${gate ? `:not(:where(${gate}))` : ""}`;
  const inside = (selector: string) =>
    gate ? `${selector}:not(:where(${gate} *))` : selector;

  const box =
    frame.kind === "box"
      ? [
          "flex: 0 0 auto;",
          `width: ${px(frame.designW)};`,
          `max-width: ${px(frame.designW)};`,
          `height: ${px(g.designH)};`,
          "margin-block: auto;",
        ]
      : [
          "flex: 1 1 0%;",
          "width: 100%;",
          `max-width: ${px(frame.maxWidth ?? frame.designW)};`,
          "height: auto;",
          "margin-block: 0;",
        ];
  const fixed = fixedH(frame);
  const band = "var(--home-band-h)";
  // The artboard's height follows the band and the padding.
  const designH =
    frame.kind === "box"
      ? `calc(${px(fixed)} + ${band} + 2 * var(--home-pad-y))`
      : `calc(${px(g.designH - frame.band.h)} + ${band})`;
  if (frame.kind === "box") box[3] = `height: ${designH};`;
  const lineTop =
    frame.kind === "box" ? "0px" : `calc((100% - ${designH}) / 2)`;
  const lineHeight =
    frame.kind === "box"
      ? designH
      : `calc(${px(g.designH - frame.band.h - 1)} + ${band})`;
  const edge = `calc((100dvh - (${px(fixed)} + ${band}) * ${fit}) / 2)`;

  return `@media (min-width: ${px(frame.minWidth)}) {
  ${root} {
    --home-fit: ${homeFitExpr(frame)};
    --card-w: ${px(frame.card.w)};
    --card-h: ${px(frame.card.h)};
    --home-band-h: ${px(frame.band.h)};
    --home-column-h: ${columnH(`${px(frame.card.h)} + var(--spacing) * ${FRAME_GAP / 4} + ${band}`)};
    --home-pad-y: ${px(frame.padY)};
    --home-c0: ${c0};
    --home-c1: ${c1};
    --home-c2: ${c2};
    --home-c3: ${c3};
    --home-cols: ${c0}fr ${c1}fr ${c2}fr ${c3}fr;
    --edge-blur-height: max(0px, min(172px, ${edge}));
    --edge-blur-max: calc(8px * ${fit});
    --edge-blur-fit: ${fit};
    --edge-blur-margin: max(0px, ${edge});
    --home-dock-left: max(${px(g.columnInset)}, calc(50% - ${px(g.columnW / 2)}));
    --home-dock-width: min(${px(g.columnW)}, 100% - ${px(2 * g.columnInset)});
  }
  ${inside("[data-home-frame]")} {
    ${box.join("\n    ")}
    padding: var(--home-pad-y) ${px(frame.padX)};
    --frame-line-top: ${lineTop};
    --frame-line-height: ${lineHeight};
  }
  ${inside('.wd-nav-dock[data-nav-state="home"]')} {
    zoom: ${fit};
    top: max(calc(var(--home-pad-y) + ${px(g.slotOffset - frame.band.h)} + ${band}), calc(50dvh / ${fit} + (${px(g.slotOffset - frame.band.h - NAV_H)} + ${band}) / 2));
    left: var(--home-dock-left);
    width: var(--home-dock-width);
  }
}`;
}

/** The short-window overrides for one frame; "" when its band is fixed. */
function shortBlock(frame: HomeFrame, gate: string): string {
  if (frame.minBandH === undefined) return "";
  const root = `html:root${gate ? `:not(:where(${gate}))` : ""}`;
  const fixed = fixedH(frame);
  const avail = "100dvh / var(--home-fit)";

  return `@media (min-width: ${px(frame.minWidth)}) and (min-height: ${SHORT_MIN_VH}) {
  ${root} {
    --home-band-h: clamp(${px(frame.minBandH)}, ${avail} - ${px(fixed + 2 * SHORT_PAD_Y)}, ${px(frame.band.h)});
    --home-pad-y: clamp(${px(SHORT_PAD_Y)}, (${avail} - ${px(fixed)} - var(--home-band-h)) / 2, ${px(frame.padY)});
  }
}`;
}

/**
 * The generated stylesheet. `dev` adds the compare gate: the toggled frame's
 * rules apply only while <html> lacks `data-tier1024="off"`. The gate sits in
 * `:where()`, so it adds no specificity and the cascade order stays the only
 * thing that picks a frame. In production `dev` is false and the gate is
 * absent from the output.
 */
export function homeFramesCss(
  options: { dev?: boolean; frames?: readonly HomeFrame[] } = {},
): string {
  const frames = options.frames ?? FRAMES;
  return [
    mobileStackCss(),
    ...frames.flatMap((frame) => {
      const gate =
        options.dev && frame.id === TOGGLED_FRAME_ID
          ? `html[${TIER_OFF_ATTR}="off"]`
          : "";
      return [frameBlock(frame, gate), shortBlock(frame, gate)];
    }),
  ]
    .filter(Boolean)
    .join("\n");
}
