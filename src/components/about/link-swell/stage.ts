import { createEdge, isEdgeAtRest } from "@/components/home/glide-spring";
import type { GlideEdge } from "@/components/home/glide-spring";
import type { LinkSwellConfig } from "./config";
import type { MeasuredBlock, MeasuredItem, MeasuredLine } from "./measure";
import {
  fitSwell,
  gapBefore,
  solveLine,
  type LinePose,
  type SolveOptions,
} from "./solve-line";
import {
  advance,
  closeWave,
  createWave,
  isShut,
  openWave,
  stepWave,
  type Wave,
} from "./wave";

export const HIGHLIGHT = "link-swell";
/** On a paragraph while its lines are drawn by the stage. */
export const ON = "data-link-swell-on";
const HOVER = "data-hover";
/** Where a link answers, and the strip that is cut from (link-swell.css). */
const HIT = "--link-swell-hit";
const HIT_LEFT = "--link-swell-hit-left";
const HIT_WIDTH = "--link-swell-hit-width";

/** Close enough to stop: well under what one device pixel can show. */
const REST_PX = 0.1;

/** The px of padding a link has at each side, and one for a hit between pixels. */
const EDGE = 2;

/** Whatever is still settling, two words never get closer than this. */
const HARD_GAP = 0.35;

type Point = { x: number; y: number };

/** The part of a link that is on one line. */
type Segment = {
  link: HTMLElement;
  group: HTMLElement;
  underline: HTMLElement;
  first: number;
  last: number;
  left: number;
  right: number;
};

type StageLine = {
  measured: MeasuredLine;
  letters: HTMLElement[];
  written: { transform: string; weight: number }[];
  segments: Segment[];
  range: Range;
  /** How open each item is, 0 to 1. */
  swell: number[];
  /**
   * The resting place that stays put, how far from it that is drawn, and where
   * that is heading: held while the cursor is on it, else back to 0.
   */
  anchor: number;
  offset: GlideEdge;
  held: number;
  /**
   * A new anchor solves to a slightly different line. Each item starts from where
   * it was drawn, `carry` px off, and the difference runs out from 1 to 0.
   */
  carry: number[];
  carried: GlideEdge;
  /** As drawn last. */
  left: number[];
  width: number[];
};

type StageLink = {
  el: HTMLElement;
  fragments: { line: StageLine; segment: Segment; from: number }[];
  /** Where each letter's centre is along the link, as if it never wrapped. */
  places: number[];
  length: number;
  wave: Wave;
  /** The share of the full size its lines have room for. */
  fit: number;
  hit: string;
};

const span = (className: string, text?: string) => {
  const el = document.createElement("span");
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

function place(el: HTMLElement, item: MeasuredItem) {
  el.style.left = `${item.left}px`;
  el.style.top = `${item.top}px`;
  el.style.lineHeight = `${item.height}px`;
  if (item.letterSpacing !== "normal") {
    el.style.letterSpacing = item.letterSpacing;
  }
}

/**
 * Stands in for the lines of one paragraph that hold links, while one is open. The
 * paragraph's text is never touched: a custom highlight paints it transparent and
 * copies of its words, at the exact places the real ones rest, are drawn on top. So
 * the paragraph keeps its breaks, its kerning, its selection and its links, and at
 * rest there is no stage at all.
 *
 * The real links stay the ones that are pointed at and pressed. While the stage is
 * up each one answers where its copy is drawn (link-swell.css), so what looks like
 * the link is the link, and growing cannot take it from under the cursor.
 */
export class Stage {
  readonly measured: MeasuredBlock;
  private readonly block: HTMLElement;
  private readonly root: HTMLElement;
  private readonly baseWeight: number;
  private readonly lines: StageLine[];
  private readonly links = new Map<Element, StageLink>();
  /** The line box around the text, which is what a link answers in. */
  private readonly leading: number;
  private fitted = "";
  shown = false;

  constructor(block: HTMLElement, measured: MeasuredBlock) {
    this.block = block;
    this.measured = measured;
    const style = getComputedStyle(block);
    this.baseWeight = parseFloat(style.fontWeight) || 400;
    this.root = document.createElement("div");
    this.root.className = "stage";
    this.root.style.fontFamily = style.fontFamily;
    this.root.style.fontSize = style.fontSize;
    this.root.style.fontStyle = style.fontStyle;
    this.root.style.fontWeight = style.fontWeight;
    this.lines = measured.lines.map((line) => this.buildLine(line, style));
    const height = measured.lines[0]?.items[0].height ?? 0;
    this.leading = Math.max(0, parseFloat(style.lineHeight) - height || 0) / 2;
    this.lines.forEach((line) => {
      for (const segment of line.segments) this.addFragment(line, segment);
    });
    for (const link of this.links.values()) link.wave = createWave(link.places);
  }

  /** Letters are numbered in reading order, on through a line break. */
  private addFragment(line: StageLine, segment: Segment) {
    let link = this.links.get(segment.link);
    if (!link) {
      link = {
        el: segment.link,
        fragments: [],
        places: [],
        length: 0,
        wave: createWave([]),
        fit: 1,
        hit: "",
      };
      this.links.set(segment.link, link);
    }
    link.fragments.push({ line, segment, from: link.places.length });
    for (let i = segment.first; i <= segment.last; i++) {
      const { width } = line.measured.items[i];
      link.places.push(link.length + width / 2);
      link.length += width;
    }
  }

  private buildLine(
    measured: MeasuredLine,
    style: CSSStyleDeclaration,
  ): StageLine {
    const segments: Segment[] = [];
    const { items } = measured;
    // Letters grow from the baseline, so the word keeps standing on its line.
    const context = document.createElement("canvas").getContext("2d")!;
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const m = context.measureText("x");
    const ascent = m.fontBoundingBoxAscent;
    const descent = m.fontBoundingBoxDescent;

    const letters = items.map((item, i) => {
      const el = span("item", item.text);
      place(el, item);
      const baseline = ascent + (item.height - ascent - descent) / 2;
      el.style.transformOrigin = `0 ${baseline}px`;
      if (!item.link) {
        this.root.append(el);
        return el;
      }
      let segment = segments.at(-1);
      if (!segment || segment.link !== item.link || segment.last !== i - 1) {
        segment = {
          link: item.link,
          group: span("link"),
          underline: span("item underline", ""),
          first: i,
          last: i,
          left: item.left,
          right: 0,
        };
        place(segment.underline, item);
        segment.group.append(segment.underline);
        this.root.append(segment.group);
        segments.push(segment);
      }
      segment.last = i;
      segment.right = item.left + item.width;
      segment.underline.textContent += item.text;
      segment.group.append(el);
      return el;
    });

    const range = document.createRange();
    const last = items.at(-1)!;
    range.setStart(items[0].node, items[0].start);
    range.setEnd(last.node, last.end);

    return {
      measured,
      letters,
      written: items.map(() => ({ transform: "", weight: 0 })),
      segments,
      range,
      swell: items.map(() => 0),
      anchor: 0,
      offset: createEdge(0),
      held: 0,
      carry: items.map(() => 0),
      carried: createEdge(0),
      left: items.map((item) => item.left),
      width: items.map((item) => item.width),
    };
  }

  /** Opens a link from the letter under the cursor (layer px). */
  open(el: Element, point: Point, config: LinkSwellConfig) {
    const link = this.links.get(el);
    if (!link) return;
    this.fit(config);
    const at = this.locate(link, point);
    openWave(link.wave, at.letter);
    this.hold(link, at, true, config);
  }

  /** Shuts it, back to the last letter the cursor was on. */
  close(el: Element, point: Point, config: LinkSwellConfig) {
    const link = this.links.get(el);
    if (!link?.wave.open) return;
    const at = this.locate(link, point);
    closeWave(link.wave, at.letter, config.softness * this.measured.fontSize);
    this.hold(link, at, false, config);
  }

  /** The letter drawn nearest a point, and the resting place under the point. */
  private locate(link: StageLink, point: Point) {
    const off = ({ measured }: StageLine) =>
      Math.max(measured.top - point.y, point.y - measured.bottom, 0);
    let on = 0;
    link.fragments.forEach(({ line }, i) => {
      if (off(line) < off(link.fragments[on].line)) on = i;
    });
    const { line, segment, from } = link.fragments[on];
    const { left, width, measured } = line;
    let i = segment.first;
    while (i < segment.last && point.x >= left[i] + width[i]) i++;
    const share = Math.min(1, Math.max(0, (point.x - left[i]) / width[i]));
    return {
      fragment: on,
      letter: from + i - segment.first,
      x: measured.items[i].left + share * measured.items[i].width,
      drawn: left[i] + share * width[i],
    };
  }

  /**
   * Anchors the link's lines: the cursor's on what is under it, the others where
   * the wave comes in, at the line break. With `keep` the anchored letter stays
   * exactly where it is now; without, it eases back to where it rests.
   */
  private hold(
    link: StageLink,
    at: { fragment: number; x: number; drawn: number },
    keep: boolean,
    config: LinkSwellConfig,
  ) {
    link.fragments.forEach(({ line, segment }, i) => {
      let x = at.x;
      let drawn = at.drawn;
      if (i !== at.fragment) {
        x = i > at.fragment ? segment.left : segment.right;
        drawn =
          i > at.fragment
            ? line.left[segment.first]
            : line.left[segment.last] + line.width[segment.last];
      }
      line.anchor = x;
      line.offset = createEdge(drawn - x);
      line.held = keep && i === at.fragment ? drawn - x : 0;
      const { shift } = this.solve(line, config);
      line.carry = line.measured.items.map(
        (item, k) => line.left[k] - item.left - shift[k],
      );
      line.carried = createEdge(1);
    });
    this.answer(config);
  }

  private options(config: LinkSwellConfig): SolveOptions {
    return {
      size: config.size,
      weight: config.weight,
      minGap: config.minGap,
      fade: config.fade * this.measured.fontSize,
    };
  }

  /** The final size of each link: what the tighter of its lines has room for. */
  private fit(config: LinkSwellConfig) {
    const key = `${config.size}|${config.weight}|${config.minGap}`;
    if (key === this.fitted) return;
    this.fitted = key;
    const options = this.options(config);
    for (const link of this.links.values()) {
      link.fit = Math.min(
        ...link.fragments.map(({ line, segment }) =>
          fitSwell(line.measured, segment.first, segment.last, options),
        ),
      );
    }
  }

  private solve(line: StageLine, config: LinkSwellConfig): LinePose {
    return solveLine(
      line.measured,
      line.swell,
      { x: line.anchor, offset: line.offset.position },
      this.options(config),
    );
  }

  /** The link under the cursor, for the colour only. */
  hover(link: Element | null) {
    for (const line of this.lines) {
      for (const segment of line.segments) {
        segment.group.toggleAttribute(HOVER, segment.link === link);
      }
    }
  }

  /** Whether every letter is back where it rests. */
  get flat(): boolean {
    for (const { wave } of this.links.values()) if (!isShut(wave)) return false;
    return this.lines.every(
      (line) => !line.offset.position && !line.carried.position,
    );
  }

  /** Moves everything on by `dt` seconds. Returns whether it is still moving. */
  step(dt: number, config: LinkSwellConfig): boolean {
    const em = this.measured.fontSize;
    let moving = false;

    this.fit(config);
    for (const { wave, fragments, fit } of this.links.values()) {
      const softness = config.softness * em;
      if (stepWave(wave, dt, { ...config, softness, em })) moving = true;
      for (const { line, segment, from } of fragments) {
        for (let i = segment.first; i <= segment.last; i++) {
          line.swell[i] = wave.letters[from + i - segment.first].position * fit;
        }
      }
    }
    for (const line of this.lines) {
      const ease = (edge: GlideEdge, target: number, near: number) => {
        const next = advance(edge, target, dt, config.spring);
        if (isEdgeAtRest(next, target, near, near * 20)) {
          return createEdge(target);
        }
        moving = true;
        return next;
      };
      line.offset = ease(line.offset, line.held, REST_PX);
      line.carried = ease(line.carried, 0, 0.005);
      this.pose(line, config);
    }
    return moving;
  }

  private pose(line: StageLine, config: LinkSwellConfig) {
    const { items } = line.measured;
    const { shift, scale, weight, width } = this.solve(line, config);
    const { carry, carried, left } = line;
    line.width = width;
    items.forEach((item, i) => {
      left[i] = item.left + shift[i] + carry[i] * carried.position;
    });
    // Two moves settling at once could close a space; walk out from the anchor and
    // keep every pair apart.
    const at = Math.max(
      0,
      items.findIndex((item) => item.left + item.width > line.anchor),
    );
    for (let i = at + 1; i < items.length; i++) {
      const least = gapBefore(items, i) * HARD_GAP;
      left[i] = Math.max(left[i], left[i - 1] + width[i - 1] + least);
    }
    for (let i = at - 1; i >= 0; i--) {
      const least = gapBefore(items, i + 1) * HARD_GAP;
      left[i] = Math.min(left[i], left[i + 1] - least - width[i]);
    }

    items.forEach((item, i) => {
      const { style } = line.letters[i];
      const written = line.written[i];
      // A far word drifts by hundredths of a pixel; a tenth is one it can show,
      // and most frames then have nothing to write for it.
      const x = (left[i] - item.left).toFixed(item.letter ? 2 : 1);
      const transform = `translateX(${x}px) scale(${scale[i].toFixed(4)})`;
      if (transform !== written.transform) {
        style.transform = written.transform = transform;
      }
      if (weight[i] !== written.weight) {
        written.weight = weight[i];
        style.fontWeight = weight[i] ? `${this.baseWeight + weight[i]}` : "";
      }
    });
    // Letters tile, so one line from the first to the last covers them all.
    for (const segment of line.segments) {
      const { first, last, underline } = segment;
      const length = left[last] + width[last] - left[first];
      underline.style.transform = `translateX(${(left[first] - segment.left).toFixed(2)}px) scaleX(${(length / (segment.right - segment.left)).toFixed(4)})`;
    }
  }

  /**
   * Puts each real link's answering area where its copy is heading, once per turn
   * rather than on every frame. A target that is already where it will end up is
   * steadier to aim at, and nothing slides under a cursor that is still.
   */
  private answer(config: LinkSwellConfig) {
    const { min } = this.lines[0].measured;
    const { top: corner } = this.measured;
    const outlines = new Map<StageLink, string[]>();
    for (const line of this.lines) {
      const { items, top, bottom } = line.measured;
      const swell = items.map(() => 0);
      const parts = Array.from(this.links.values()).flatMap((link) =>
        link.fragments
          .filter((fragment) => fragment.line === line)
          .map(({ segment }) => ({ link, segment })),
      );
      for (const { link, segment } of parts) {
        if (link.wave.open)
          swell.fill(link.fit, segment.first, segment.last + 1);
      }
      const { shift, width } = solveLine(
        line.measured,
        swell,
        { x: line.anchor, offset: line.held },
        this.options(config),
      );
      // Outwards, and `EDGE` over: never less than the link answers in at rest,
      // or a cursor on its very edge would open it and lose it.
      const y0 = Math.round(top - this.leading - corner);
      const y1 = Math.round(bottom + this.leading - corner);
      for (const { link, segment } of parts) {
        const { first, last } = segment;
        const start = items[first].left + shift[first];
        const end = items[last].left + shift[last] + width[last];
        const x0 = Math.floor(start - min) - EDGE;
        const x1 = Math.ceil(end - min) + EDGE;
        // Every box in one outline, each reached from the same corner.
        const outline = `0 0,${x0}px ${y0}px,${x1}px ${y0}px,${x1}px ${y1}px,${x0}px ${y1}px,${x0}px ${y0}px`;
        outlines.set(link, [...(outlines.get(link) ?? []), outline]);
      }
    }
    for (const [link, outline] of outlines) {
      const hit = `polygon(${outline.join()})`;
      if (hit === link.hit) continue;
      link.hit = hit;
      link.el.style.setProperty(HIT, hit);
    }
  }

  /** Swaps the stage in for the real lines, in one frame. */
  show(root: ShadowRoot, highlight: Highlight) {
    if (this.shown) return;
    this.shown = true;
    for (const line of this.lines) highlight.add(line.range);
    root.append(this.root);
    const { min, max } = this.lines[0].measured;
    this.block.style.setProperty(HIT_LEFT, `${min - this.measured.left}px`);
    this.block.style.setProperty(HIT_WIDTH, `${max - min}px`);
    this.block.setAttribute(ON, "");
  }

  /** The real lines back, at once. */
  hide(highlight: Highlight) {
    if (!this.shown) return;
    this.shown = false;
    this.hover(null);
    for (const line of this.lines) {
      highlight.delete(line.range);
      line.swell.fill(0);
      line.held = 0;
      line.offset = createEdge(0);
      line.carried = createEdge(0);
      line.left = line.measured.items.map((item) => item.left);
      line.width = line.measured.items.map((item) => item.width);
    }
    for (const link of this.links.values()) {
      link.wave = createWave(link.places);
      link.hit = "";
      link.el.style.removeProperty(HIT);
    }
    this.root.remove();
    this.block.style.removeProperty(HIT_LEFT);
    this.block.style.removeProperty(HIT_WIDTH);
    this.block.removeAttribute(ON);
  }
}
