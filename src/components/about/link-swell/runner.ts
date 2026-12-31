import { registerResizeStep } from "@/lib/resize-step";
import { LINK_SWELL_QUERY, type LinkSwellConfig } from "./config";
import { measureBlock } from "./measure";
import { HIGHLIGHT, Stage } from "./stage";
import { stageRoot } from "./stage-css";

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
 * Letters of the links in `host` swell near the cursor and push what is next to
 * them. Mouse only; without custom highlights, with reduced motion or in forced
 * colours nothing here runs and the links keep their CSS hover.
 *
 * One rAF loop, only while something moves: it reads (the layer's place on
 * screen), steps the springs, then writes. Resting places are measured once and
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

  /** The paragraphs that hold links; null until looked up. */
  let blocks: Set<HTMLElement> | null = null;
  /** A paragraph is measured the first time the cursor is on it. */
  const stages = new Map<HTMLElement, Stage>();
  let measuredWith = "";
  let cursor: { x: number; y: number } | null = null;
  let hovered: Element | null = null;
  let selecting = false;
  /** A scroll can put a shown paragraph back on the reveal's timeline. */
  let scrolled = false;
  let frame = 0;
  let last = 0;

  const kick = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  /** What a measurement depends on beyond the text itself. */
  const measureKey = ({ weight, spill }: LinkSwellConfig) =>
    `${weight}|${spill}`;

  const anyShown = () => {
    for (const stage of stages.values()) if (stage.shown) return true;
    return false;
  };
  const hideAll = () => stages.forEach((stage) => stage.hide(highlight));
  const drop = () => {
    hideAll();
    stages.clear();
    blocks = null;
  };

  function findBlocks(): Set<HTMLElement> {
    const found = new Set<HTMLElement>();
    for (const link of host.querySelectorAll(links)) {
      const block = link.closest("p") ?? link.parentElement;
      if (block) found.add(block);
    }
    return found;
  }

  /** Whether the cursor is on the block, or close enough for its edge lines. */
  function under(block: HTMLElement, y: number, reach: number): boolean {
    const { top, bottom } = block.getBoundingClientRect();
    const slop = reach * parseFloat(getComputedStyle(block).fontSize);
    return y > top - slop && y < bottom + slop;
  }

  function tick(now: number) {
    frame = 0;
    const settings = config();
    const live = allowed.matches && !selecting;
    const point = live ? cursor : null;

    if (!live) hideAll();
    if (!point && !anyShown()) {
      last = 0;
      return;
    }
    const key = measureKey(settings);
    if (key !== measuredWith) drop();
    measuredWith = key;

    // Reads.
    const rect = layer.getBoundingClientRect();
    const zoom = layer.offsetWidth ? rect.width / layer.offsetWidth : 1;
    const local = point && {
      x: (point.x - rect.left) / zoom,
      y: (point.y - rect.top) / zoom,
    };
    const ready = new Set<HTMLElement>();
    blocks ??= findBlocks();
    for (const block of blocks) {
      const wanted = point && under(block, point.y, settings.reach);
      const shown = stages.get(block)?.shown ?? false;
      if (!wanted && !shown) continue;
      if ((!shown || scrolled) && !settled(block)) continue;
      ready.add(block);
      if (stages.has(block)) continue;
      const place = { left: rect.left, top: rect.top, zoom };
      stages.set(
        block,
        new Stage(
          block,
          measureBlock(block, links, place, settings.weight, settings.spill),
        ),
      );
    }

    scrolled = false;

    // Writes. The first frame after a stop has no frame before it to be late by.
    const dt = last ? ((now - last) / 1000) * timeScale() : 0;
    let moving = false;
    for (const [block, stage] of stages) {
      if (!ready.has(block)) {
        stage.hide(highlight);
        continue;
      }
      const answers = stage.aim(local, settings);
      if (answers && !stage.shown) {
        // Drawn at rest for one frame, so the colour changes from there, in step
        // with the real link's.
        stage.show(root, highlight);
        moving = true;
        continue;
      }
      if (!stage.shown) continue;
      stage.hover(hovered);
      if (stage.step(dt, settings)) moving = true;
      else if (!answers) stage.hide(highlight);
    }
    last = moving ? now : 0;
    if (moving) kick();
  }

  const release = () => {
    cursor = null;
    kick();
  };
  const onMove = (event: PointerEvent) => {
    // A press that moves is a selection or a drag, not a hover.
    if (event.pointerType !== "mouse" || event.buttons) return release();
    cursor = { x: event.clientX, y: event.clientY };
    kick();
  };
  const onOver = (event: PointerEvent) => {
    const link =
      event.pointerType === "mouse"
        ? (event.target as Element).closest(links)
        : null;
    if (link === hovered) return;
    hovered = link;
    if (anyShown()) kick();
  };
  const onLeave = () => {
    hovered = null;
    release();
  };
  // The page moving under a still cursor lets go of what leaves it, but never
  // starts a swell: only a hand does.
  const onScroll = () => {
    if (anyShown()) {
      scrolled = true;
      kick();
    } else cursor = null;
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
    cursor = null;
  };
  const onAllowed = () => {
    if (!allowed.matches) drop();
  };
  /** The resting places are no longer true: the real text is, at once. */
  const invalidate = () => {
    drop();
    if (cursor) kick();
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
  host.addEventListener("pointermove", onMove, passive);
  host.addEventListener("pointerover", onOver, passive);
  host.addEventListener("pointerleave", onLeave, passive);
  host.addEventListener("pointercancel", onLeave, passive);
  host.addEventListener("dragstart", onDrag, passive);
  document.addEventListener("selectionchange", onSelection, passive);
  document.addEventListener("scroll", onScroll, { ...passive, capture: true });
  window.addEventListener("blur", release, passive);
  allowed.addEventListener("change", onAllowed, passive);

  return () => {
    listeners.abort();
    step.destroy();
    text.disconnect();
    cancelAnimationFrame(frame);
    drop();
  };
}
