import { registerResizeStep } from "@/lib/resize-step";
import { LINK_SWELL_QUERY, type LinkSwellConfig } from "./config";
import { measureBlock } from "./measure";
import { HIGHLIGHT, Stage } from "./stage";
import { stageRoot } from "./stage-css";

/** The most the first moving frame can stand for. */
const FIRST_FRAME_S = 1 / 60;

export type LinkSwellOptions = {
  /** Holds the paragraphs; the cursor is followed inside it only. */
  host: HTMLElement;
  /** An empty absolute box that scrolls with the host; the copies go here. */
  layer: HTMLElement;
  /** Which links swell. */
  links: string;
  /** Read on every frame, so the dev panel can change it live. */
  config: () => LinkSwellConfig;
  /** Dev only: 0.1 plays the springs at a tenth of their speed. */
  timeScale?: () => number;
};

export function supportsLinkSwell(): boolean {
  return (
    typeof CSS !== "undefined" &&
    "highlights" in CSS &&
    typeof Highlight === "function"
  );
}

/**
 * Whether the block is where it rests: no entrance, reveal or fade has hold of it
 * or of anything it is in. An animation on a scroll timeline is always listed, so
 * what counts is whether it has an effect now.
 */
function settled(block: HTMLElement): boolean {
  for (let el: HTMLElement | null = block; el; el = el.parentElement) {
    const moving = el
      .getAnimations()
      .some(({ effect }) => effect?.getComputedTiming().progress != null);
    if (moving || parseFloat(getComputedStyle(el).opacity) < 1) return false;
  }
  return true;
}

/**
 * A link in `host` opens from the letter under the cursor, both ways, until all of
 * it is big, and stays so while it is hovered; what is next to it makes room. Mouse
 * only; without custom highlights, with reduced motion or in forced colours nothing
 * here runs and the links keep their CSS hover.
 *
 * One rAF loop, only while something moves. Resting places are measured once and
 * dropped when the text, its width or its font changes.
 */
export function runLinkSwell({
  host,
  layer,
  links,
  config,
  timeScale = () => 1,
}: LinkSwellOptions): () => void {
  if (!supportsLinkSwell()) return () => {};

  const root = stageRoot(layer);
  const allowed = window.matchMedia(LINK_SWELL_QUERY);
  const highlight = CSS.highlights.get(HIGHLIGHT) ?? new Highlight();
  CSS.highlights.set(HIGHLIGHT, highlight);

  /** A paragraph is measured the first time one of its links is hovered. */
  const stages = new Map<HTMLElement, Stage>();
  let measuredWith = "";
  /** Where the cursor was last seen, and whether a hand has put it there. */
  let cursor: { x: number; y: number } | null = null;
  let pointing = false;
  let hovered: HTMLElement | null = null;
  /** The open link, and the paragraph it is in. */
  let active: { link: HTMLElement; block: HTMLElement } | null = null;
  let selecting = false;
  /** A scroll can put a shown paragraph back on the reveal's timeline. */
  let scrolled = false;
  /** The cursor has just come into the copy: measure before it gets to a link. */
  let warm = false;
  /** The stage has just gone up. */
  let fresh = false;
  let frame = 0;
  let last = 0;

  const kick = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  /** What a measurement depends on beyond the text itself. */
  const measureKey = ({ weight }: LinkSwellConfig) => `${weight}`;

  const anyShown = () => {
    for (const stage of stages.values()) if (stage.shown) return true;
    return false;
  };
  const hideAll = () => {
    stages.forEach((stage) => stage.hide(highlight));
    active = null;
  };
  const drop = () => {
    hideAll();
    stages.clear();
  };
  const blockOf = (link: HTMLElement) =>
    link.closest("p") ?? link.parentElement!;

  function build(block: HTMLElement, rect: DOMRect, zoom: number): Stage {
    const place = { left: rect.left, top: rect.top, zoom };
    return new Stage(block, measureBlock(block, links, place, config().weight));
  }

  /** Shuts the open link and opens `wanted`. Returns whether it did either. */
  function turn(wanted: HTMLElement | null, settings: LinkSwellConfig) {
    const rect = layer.getBoundingClientRect();
    const zoom = layer.offsetWidth ? rect.width / layer.offsetWidth : 1;
    const point = cursor && {
      x: (cursor.x - rect.left) / zoom,
      y: (cursor.y - rect.top) / zoom,
    };
    /** Measured, and still where it was measured. */
    const ready = (block: HTMLElement) => {
      if (stages.get(block)?.shown && !scrolled) return true;
      if (!settled(block)) return false;
      if (!stages.has(block)) stages.set(block, build(block, rect, zoom));
      return true;
    };
    if (warm)
      host
        .querySelectorAll<HTMLElement>(links)
        .forEach((link) => ready(blockOf(link)));
    warm = false;
    const next = wanted && ready(blockOf(wanted)) ? wanted : null;
    if (scrolled) {
      for (const [block, stage] of stages) {
        if (!stage.shown || settled(block)) continue;
        stage.hide(highlight);
        if (active?.block === block) active = null;
      }
      scrolled = false;
    }

    if (!point || next === (active?.link ?? null)) return false;
    if (active) {
      stages.get(active.block)?.close(active.link, point, settings);
      active = null;
    }
    if (next) {
      const block = blockOf(next);
      const stage = stages.get(block)!;
      // Drawn at rest for one frame, so the colour changes from there, in step
      // with the real link's.
      if (!stage.shown) fresh = true;
      stage.show(root, highlight);
      stage.open(next, point, settings);
      active = { link: next, block };
    }
    return true;
  }

  function tick(now: number) {
    frame = 0;
    const settings = config();

    if (!allowed.matches || selecting) hideAll();
    const key = measureKey(settings);
    if (key !== measuredWith) drop();
    measuredWith = key;

    // A link with the keyboard's ring on it stays still, like the ring.
    const wanted =
      hovered &&
      pointing &&
      allowed.matches &&
      !selecting &&
      hovered.matches(":hover") &&
      !hovered.matches(":focus-visible")
        ? hovered
        : null;
    if (!wanted && !anyShown() && !warm) {
      last = 0;
      return;
    }

    // Only a turn reads the page: a read on every frame would make the browser
    // work out its styles twice, once for it and once for what is written after.
    let moving = false;
    if (warm || scrolled || wanted !== (active?.link ?? null)) {
      moving = turn(wanted, settings);
    }

    // The first frame after a stop has no frame before it to be late by.
    let dt = last ? (now - last) / 1000 : 0;
    // Nor is putting the stage up time the wave has been running.
    if (fresh && dt) {
      dt = Math.min(dt, FIRST_FRAME_S);
      fresh = false;
    }
    dt *= timeScale();
    for (const stage of stages.values()) {
      if (!stage.shown) continue;
      if (dt) {
        stage.hover(hovered);
        if (stage.step(dt, settings)) moving = true;
        else if (!moving && stage.flat) stage.hide(highlight);
      }
    }
    last = moving ? now : 0;
    if (moving) kick();
  }

  const at = (event: PointerEvent) => {
    cursor = { x: event.clientX, y: event.clientY };
  };
  const linkAt = (event: PointerEvent) =>
    event.pointerType === "mouse"
      ? (event.target as Element).closest<HTMLElement>(links)
      : null;
  const letGo = () => {
    pointing = false;
    if (active) kick();
  };
  const onMove = (event: PointerEvent) => {
    // A press that moves is a selection or a drag, not a hover.
    if (event.pointerType !== "mouse" || event.buttons) return letGo();
    at(event);
    pointing = true;
    hovered = linkAt(event);
    // Inside an open link there is nothing to do: it stays as it is.
    if (hovered !== (active?.link ?? null)) kick();
  };
  const onOver = (event: PointerEvent) => {
    const link = linkAt(event);
    if (link === hovered) return;
    hovered = link;
    if (event.pointerType === "mouse") at(event);
    if (anyShown()) kick();
  };
  const onEnter = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || !allowed.matches) return;
    warm = true;
    kick();
  };
  const onLeave = (event: PointerEvent) => {
    hovered = null;
    if (event.pointerType === "mouse") at(event);
    letGo();
  };
  // The page moving under a still cursor lets go of what leaves it, but never
  // opens a link: only a hand does.
  const onScroll = () => {
    if (!active) pointing = false;
    if (!anyShown()) return;
    scrolled = true;
    kick();
  };
  // A selection is painted on the real text, so the real text has to be there.
  const onSelection = () => {
    const selection = document.getSelection();
    const was = selecting;
    selecting =
      !!selection &&
      !selection.isCollapsed &&
      selection.rangeCount > 0 &&
      selection.getRangeAt(0).intersectsNode(host);
    if (selecting && !was) kick();
  };
  const onDrag = () => {
    drop();
    pointing = false;
  };
  const onAllowed = () => {
    if (!allowed.matches) drop();
    else if (hovered) kick();
  };
  /** The resting places are no longer true: the real text is, at once. */
  const invalidate = () => {
    drop();
    if (hovered) kick();
  };

  const step = registerResizeStep({
    targets: [host],
    read: () => true,
    write: invalidate,
  });
  // The text itself changing (EvenRag's own breaks, an edit).
  const text = new MutationObserver(invalidate);
  text.observe(host, { childList: true, characterData: true, subtree: true });

  const listeners = new AbortController();
  const passive = { passive: true, signal: listeners.signal };
  host.addEventListener("pointerenter", onEnter, passive);
  host.addEventListener("pointermove", onMove, passive);
  host.addEventListener("pointerover", onOver, passive);
  host.addEventListener("pointerleave", onLeave, passive);
  host.addEventListener("pointercancel", onLeave, passive);
  host.addEventListener("dragstart", onDrag, passive);
  document.addEventListener("selectionchange", onSelection, passive);
  document.addEventListener("scroll", onScroll, { ...passive, capture: true });
  window.addEventListener("blur", letGo, passive);
  allowed.addEventListener("change", onAllowed, passive);

  return () => {
    listeners.abort();
    step.destroy();
    text.disconnect();
    cancelAnimationFrame(frame);
    drop();
  };
}
