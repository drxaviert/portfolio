import type { LinkSwellConfig } from "./config";
import type { MeasuredBlock, MeasuredItem, MeasuredLine } from "./measure";
import {
  fitSize,
  solveLine,
  type SolveOptions,
  type Swell,
} from "./solve-line";
import {
  closeWave,
  createWave,
  isShut,
  openWave,
  smoothstep,
  stepWave,
  type Wave,
} from "./wave";

export const HIGHLIGHT = "link-swell";
/** On a paragraph while its lines are drawn by the stage. */
export const ON = "data-link-swell-on";
const HOVER = "data-hover";
/** Where a link answers (link-swell.css). */
const HIT = "--link-swell-hit";

/** The px of padding a link has at each side, and one for a hit between pixels. */
const EDGE = 2;

type Point = { x: number; y: number };

/** The part of a link that is on one line. */
type Segment = {
  link: HTMLElement;
  group: HTMLElement;
  underline: HTMLElement;
  first: number;
  last: number;
};

type StageLine = {
  measured: MeasuredLine;
  letters: HTMLElement[];
  written: { transform: string; weight: number }[];
  segments: Segment[];
  range: Range;
  swells: (Swell | null)[];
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
  /** The size its lines have room for. */
  size: number;
  /** While open: where the cursor came in, which stays the link's. */
  reach: { line: StageLine; x: number } | null;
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
        size: 1,
        reach: null,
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
      const el = span("item", item.link ? "" : item.text);
      place(el, item);
      const baseline = ascent + (item.height - ascent - descent) / 2;
      el.style.transformOrigin = `0 ${baseline}px`;
      if (!item.link) {
        this.root.append(el);
        return el;
      }
      el.append(span("inner", item.text));
      let segment = segments.at(-1);
      if (!segment || segment.link !== item.link || segment.last !== i - 1) {
        segment = {
          link: item.link,
          group: span("link"),
          underline: span("item underline"),
          first: i,
          last: i,
        };
        place(segment.underline, item);
        segment.underline.append(span("inner", ""));
        segment.group.append(segment.underline);
        this.root.append(segment.group);
        segments.push(segment);
      }
      segment.last = i;
      segment.underline.firstElementChild!.textContent += item.text;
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
      swells: items.map((item) => (item.letter ? { open: 0, size: 1 } : null)),
      left: items.map((item) => item.left),
      width: items.map((item) => item.width),
    };
  }

  /** Opens a link from the letter under the cursor (layer px). */
  open(el: Element, point: Point, config: LinkSwellConfig) {
    const link = this.links.get(el);
    if (!link) return;
    this.fit(config);
    const { letter, line } = this.locate(link, point);
    openWave(link.wave, letter);
    link.reach = { line, x: point.x };
    this.answer(config);
  }

  /** Shuts it, back to the last letter the cursor was on. */
  close(el: Element, point: Point, config: LinkSwellConfig) {
    const link = this.links.get(el);
    if (!link?.wave.open) return;
    const { letter } = this.locate(link, point);
    closeWave(link.wave, letter, config.softness * this.measured.fontSize);
    link.reach = null;
    this.answer(config);
  }

  /** The letter drawn nearest a point, and the line it is on. */
  private locate(link: StageLink, point: Point) {
    const off = ({ measured }: StageLine) =>
      Math.max(measured.top - point.y, point.y - measured.bottom, 0);
    let on = 0;
    link.fragments.forEach(({ line }, i) => {
      if (off(line) < off(link.fragments[on].line)) on = i;
    });
    const { line, segment, from } = link.fragments[on];
    const { left, width } = line;
    let i = segment.first;
    while (i < segment.last && point.x >= left[i] + width[i]) i++;
    return { letter: from + i - segment.first, line };
  }

  private options(config: LinkSwellConfig): SolveOptions {
    return {
      weight: Math.max(0, config.weight - this.baseWeight),
      tracking: config.tracking * this.measured.fontSize,
      minGap: config.minGap,
    };
  }

  /** The final size of each link: what the tighter of its lines has room for. */
  private fit(config: LinkSwellConfig) {
    const key = `${config.size}|${config.weight}|${config.tracking}|${config.minGap}`;
    if (key === this.fitted) return;
    this.fitted = key;
    const options = this.options(config);
    for (const link of this.links.values()) {
      link.size = Math.min(
        ...link.fragments.map(({ line, segment: { first, last } }) =>
          fitSize(line.measured, first, last, config.size, options),
        ),
      );
    }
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
    return Array.from(this.links.values()).every(({ wave }) => isShut(wave));
  }

  /** Moves everything on by `dt` seconds. Returns whether it is still moving. */
  step(dt: number, config: LinkSwellConfig): boolean {
    const em = this.measured.fontSize;
    let moving = false;

    this.fit(config);
    for (const { wave, fragments, size } of this.links.values()) {
      const softness = config.softness * em;
      if (stepWave(wave, dt, { ...config, softness, em })) moving = true;
      // The most open letter decides for the whole link, on every line it is on, so
      // the underline is only whole again under a link that is all but at rest.
      const open = Math.max(...wave.letters.map(({ position }) => position));
      const faded = smoothstep(open / Math.max(config.underline, 0.01));
      for (const { line, segment, from } of fragments) {
        segment.underline.style.opacity = `${1 - faded}`;
        for (let i = segment.first; i <= segment.last; i++) {
          const open = wave.letters[from + i - segment.first].position;
          line.swells[i] = { open, size };
        }
      }
    }
    for (const line of this.lines) this.pose(line, config);
    return moving;
  }

  private pose(line: StageLine, config: LinkSwellConfig) {
    const { items } = line.measured;
    const { shift, scale, weight, width } = solveLine(
      line.measured,
      line.swells,
      this.options(config),
    );
    const left = items.map((item, i) => item.left + shift[i]);
    line.left = left;
    line.width = width;

    items.forEach((_, i) => {
      const { style } = line.letters[i];
      const written = line.written[i];
      const transform = `translateX(${shift[i].toFixed(2)}px) scale(${scale[i].toFixed(4)})`;
      if (transform !== written.transform) {
        style.transform = written.transform = transform;
      }
      if (weight[i] !== written.weight) {
        written.weight = weight[i];
        style.fontWeight = weight[i] ? `${this.baseWeight + weight[i]}` : "";
      }
    });
    // An underline goes where its word goes. It never stretches: a link that grows
    // has let go of it (step).
    for (const { first, underline } of line.segments) {
      underline.style.transform = `translateX(${shift[first].toFixed(2)}px)`;
    }
  }

  /**
   * Puts each real link's answering area where its copy is heading, once per turn
   * rather than on every frame. A target that is already where it will end up is
   * steadier to aim at, and nothing slides under a cursor that is still.
   */
  private answer(config: LinkSwellConfig) {
    const { left: min, top: corner } = this.measured;
    const outlines = new Map<StageLink, string[]>();
    for (const line of this.lines) {
      const { items, top, bottom } = line.measured;
      const swells: (Swell | null)[] = items.map(() => null);
      const parts = Array.from(this.links.values()).flatMap((link) =>
        link.fragments
          .filter((fragment) => fragment.line === line)
          .map(({ segment }) => ({ link, segment })),
      );
      for (const { link, segment } of parts) {
        if (!link.wave.open) continue;
        swells.fill(
          { open: 1, size: link.size },
          segment.first,
          segment.last + 1,
        );
      }
      const { shift, width } = solveLine(
        line.measured,
        swells,
        this.options(config),
      );
      const y0 = Math.round(top - this.leading - corner);
      const y1 = Math.round(bottom + this.leading - corner);
      for (const { link, segment } of parts) {
        const { first, last } = segment;
        let start = items[first].left + shift[first];
        let end = items[last].left + shift[last] + width[last];
        // Come into while another link held it further along the line, a link can
        // settle short of the cursor. It keeps the cursor it was opened with.
        if (link.reach?.line === line) {
          start = Math.min(start, link.reach.x);
          end = Math.max(end, link.reach.x);
        }
        // From `EDGE` left of the paragraph, outwards and `EDGE` over: never less than the link answers in at rest,
        // or a cursor on its very edge would open it and lose it.
        const x0 = Math.floor(start - min);
        const x1 = Math.ceil(end - min) + 2 * EDGE;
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
    this.block.setAttribute(ON, "");
  }

  /** The real lines back, at once. */
  hide(highlight: Highlight) {
    if (!this.shown) return;
    this.shown = false;
    this.hover(null);
    for (const line of this.lines) {
      highlight.delete(line.range);
      line.swells.forEach((swell) => swell && (swell.open = 0));
      line.left = line.measured.items.map((item) => item.left);
      line.width = line.measured.items.map((item) => item.width);
    }
    for (const link of this.links.values()) {
      link.wave = createWave(link.places);
      link.reach = null;
      link.hit = "";
      link.el.style.removeProperty(HIT);
    }
    this.root.remove();
    this.block.removeAttribute(ON);
  }
}
