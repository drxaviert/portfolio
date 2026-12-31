import {
  createEdge,
  GLIDE_MAX_STEP_S,
  isEdgeAtRest,
  stepEdge,
  type GlideEdge,
  type GlideSpring,
} from "@/components/home/glide-spring";
import type { LinkSwellConfig } from "./config";
import type { MeasuredBlock, MeasuredItem, MeasuredLine } from "./measure";
import { falloff, solveLine } from "./solve-line";

export const HIGHLIGHT = "link-swell";
/** On a paragraph while its lines are drawn by the stage. */
export const ON = "data-link-swell-on";
const HOVER = "data-hover";

/** Close enough to stop: well under what one device pixel can show. */
const REST_PX = 0.1;
const REST_PX_VELOCITY = 2;
const REST_STRENGTH = 0.002;
const REST_VELOCITY = 0.05;

/** A longer frame than this is a stall: go on from where it was. */
const MAX_FRAME_S = 0.1;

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
  /** The swell's centre and size, and where each is heading. */
  x: GlideEdge;
  strength: GlideEdge;
  aim: { x: number; strength: number };
};

/**
 * A spring step of any length: stepEdge stops at one 30th of a second, which on a
 * slow page would play the swell in slow motion.
 */
function advance(
  edge: GlideEdge,
  target: number,
  dt: number,
  spring: GlideSpring,
): GlideEdge {
  for (let left = Math.min(dt, MAX_FRAME_S); left > 0; left -= GLIDE_MAX_STEP_S)
    edge = stepEdge(edge, target, left, spring);
  return edge;
}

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
 * Stands in for the lines of one paragraph that hold links, while they move. The
 * paragraph itself is never touched beyond one attribute: its text is painted
 * transparent by a custom highlight and copies of its words, at the exact places
 * the real ones rest, are drawn on top. So the paragraph keeps its breaks, its
 * kerning, its selection and its links, and at rest there is no stage at all.
 */
export class Stage {
  readonly measured: MeasuredBlock;
  private readonly block: HTMLElement;
  private readonly root: HTMLElement;
  private readonly baseWeight: number;
  private readonly lines: StageLine[];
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
      x: createEdge(0),
      strength: createEdge(0),
      aim: { x: 0, strength: 0 },
    };
  }

  /**
   * Aims every line at the cursor (layer px), or at rest with none. Returns
   * whether any line answers it.
   */
  aim(
    point: { x: number; y: number } | null,
    config: LinkSwellConfig,
  ): boolean {
    const em = this.measured.fontSize;
    let any = false;

    for (const line of this.lines) {
      line.aim.strength = 0;
      if (!point) continue;
      const { top, bottom } = line.measured;
      const near = line.segments.some(
        (s) =>
          Math.max(s.left - point.x, point.x - s.right) < config.radius * em,
      );
      if (!near) continue;
      line.aim.strength = falloff(
        Math.max(top - point.y, point.y - bottom, 0),
        config.reach * em,
      );
      if (!line.aim.strength) continue;
      any = true;
      line.aim.x = point.x;
      // From flat it comes up under the cursor, not where it last went down.
      if (line.strength.position < REST_STRENGTH) line.x = createEdge(point.x);
    }
    return any;
  }

  /** The link under the cursor, for the colour only. */
  hover(link: Element | null) {
    for (const line of this.lines) {
      for (const segment of line.segments) {
        segment.group.toggleAttribute(HOVER, segment.link === link);
      }
    }
  }

  /** Moves everything on by `dt` seconds. Returns whether it is still moving. */
  step(dt: number, config: LinkSwellConfig): boolean {
    let moving = false;

    for (const line of this.lines) {
      const { aim } = line;
      line.x = advance(line.x, aim.x, dt, config.follow);
      line.strength = advance(line.strength, aim.strength, dt, config.spring);
      if (isEdgeAtRest(line.x, aim.x, REST_PX, REST_PX_VELOCITY)) {
        line.x = createEdge(aim.x);
      } else if (aim.strength) {
        moving = true;
      }
      if (
        isEdgeAtRest(line.strength, aim.strength, REST_STRENGTH, REST_VELOCITY)
      ) {
        line.strength = createEdge(aim.strength);
      } else {
        moving = true;
      }
      this.pose(line, config);
    }
    return moving;
  }

  private pose(line: StageLine, config: LinkSwellConfig) {
    const em = this.measured.fontSize;
    const { items } = line.measured;
    const { shift, scale, weight, width } = solveLine(
      line.measured,
      { x: line.x.position, strength: line.strength.position },
      {
        peak: config.peak,
        weight: config.weight,
        minGap: config.minGap,
        radius: config.radius * em,
        push: config.push * em,
      },
    );

    items.forEach((item, i) => {
      const { style } = line.letters[i];
      const written = line.written[i];
      // A far word drifts by hundredths of a pixel; a tenth is one it can show,
      // and most frames then have nothing to write for it.
      const x = shift[i].toFixed(item.letter ? 2 : 1);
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
    for (const { first, last, left, right, underline } of line.segments) {
      const from = left + shift[first];
      const to = items[last].left + shift[last] + width[last];
      underline.style.transform = `translateX(${shift[first].toFixed(2)}px) scaleX(${((to - from) / (right - left)).toFixed(4)})`;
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

  /** Flat at once, and the real lines back. */
  hide(highlight: Highlight) {
    if (!this.shown) return;
    this.shown = false;
    this.hover(null);
    for (const line of this.lines) {
      highlight.delete(line.range);
      line.strength = createEdge(0);
    }
    this.root.remove();
    this.block.removeAttribute(ON);
  }
}
