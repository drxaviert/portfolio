"use client";

import {
  Children,
  useEffect,
  useLayoutEffect,
  useRef,
  useId,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { parseTiming, tweenScrollTop } from "@/components/motion/scroll-tween";
import { parseMs } from "@/lib/motion-tokens";
import { registerResizeStep } from "@/lib/resize-step";
import "./read-more.css";

/** An element's height in its own CSS px, fractions kept (offsetHeight rounds). */
function heightOf(el: Element | null) {
  return (el && parseFloat(getComputedStyle(el).height)) || 0;
}

/** Whether the panel's height is in transition right now. */
function isMoving(panel: HTMLElement | null): boolean {
  return (
    typeof panel?.getAnimations === "function" &&
    panel.getAnimations().length > 0
  );
}

/**
 * How far the page will scroll once the disclosure is closed, read from the real
 * layout. The height that leaves the disclosure is not the height that leaves the
 * page: beside a taller photo the page gives up less, or nothing. So the browser
 * is asked: a negative margin takes the leaving height out of the flow for one
 * synchronous layout, which is the closed page in any column arrangement, and it
 * touches nothing that transitions. Pin the column (min-height) first, so that
 * layout cannot clamp the scroll. Rounded down, so a scroll to it always fits.
 */
export function closedScrollMax(
  scroller: HTMLElement,
  column: HTMLElement,
  panel: HTMLElement,
) {
  const disclosure = panel.parentElement!;
  const main = column.querySelector(".wd-reader-main");
  // The divider's box closes after the panel does, so it counts too.
  const leaving = heightOf(panel) + heightOf(panel.previousElementSibling);
  const max = scroller.scrollHeight - scroller.clientHeight;
  const { paddingTop, paddingBottom } = getComputedStyle(column);
  const room =
    heightOf(column) - parseFloat(paddingTop) - parseFloat(paddingBottom);

  disclosure.style.marginBottom = `${-leaving}px`;
  const closed = heightOf(main);
  disclosure.style.marginBottom = "";

  return Math.max(0, Math.floor(max - (room - closed)));
}

/**
 * Scrolls the reader back for the whole length of the collapse. The closing
 * panel shrinks the page, and the browser clamps scrollTop to the new maximum,
 * which ends a scroll tied to the panel's height early (the page can fit the
 * viewport long before the panel is closed). So the scroll is its own tween
 * (scroll-tween.ts), to min(start, closedScrollMax) on the panel's own duration
 * and curve (read from its computed transition, so the two cannot drift).
 *
 * The reader column is pinned (min-height) for as long as the page is shorter
 * than the scroll needs, so nothing is ever clamped in one step:
 * - on its own, the pin is the column's height at the click, let go once the
 *   panel and the divider are shut and the scroll is within the closed page;
 * - input takes the scroll over, and the pin then comes down with the tween's
 *   position: the reader is free above it and eased back below it;
 * - a reopen (or another scroll) ends the tween, and the pin waits for the panel
 *   to rest.
 *
 * A resize or a reflow on the way measures the target again. Reduced motion has
 * no panel transition, so the browser's own clamp is already the instant result
 * and nothing runs.
 */
function followCollapse(
  toggle: HTMLElement | null,
  panel: HTMLElement | null,
  cancelRef: { current: (() => void) | null },
) {
  const scroller = toggle?.closest<HTMLElement>(".wd-reader-scroll");
  const column = scroller?.querySelector<HTMLElement>(".wd-reader-column");
  if (!scroller || !column || !panel) return;

  const start = scroller.scrollTop;
  const pin = (height: number) => {
    column.style.minHeight = `${height}px`;
  };
  const unpin = () => {
    column.style.minHeight = "";
    cancelRef.current = null;
  };
  const layout = () =>
    [
      scroller.clientWidth,
      scroller.clientHeight,
      panel.parentElement?.offsetTop,
    ].join();
  const measure = () => ({
    at: layout(),
    top: Math.min(start, closedScrollMax(scroller, column, panel)),
    // What the column's height is over the scroll it allows.
    over: column.offsetHeight - scroller.scrollHeight + scroller.clientHeight,
  });

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || start <= 0) return unpin();
  pin(column.offsetHeight);
  let target = measure();
  // A pixel is rounding: the closed page already holds the scroll as it is.
  if (start - target.top <= 1) return unpin();

  const rulebox = panel.previousElementSibling as HTMLElement | null;
  const letGo = () => {
    if (!isMoving(panel)) return unpin();
    const frame = requestAnimationFrame(letGo);
    cancelRef.current = () => cancelAnimationFrame(frame);
  };
  cancelRef.current = tweenScrollTop(
    scroller,
    () => {
      if (target.at !== layout()) target = measure();
      return target.top;
    },
    {
      duration: () => parseMs(getComputedStyle(panel).transitionDuration),
      ease: () => parseTiming(getComputedStyle(panel).transitionTimingFunction),
      settle: () => panel.offsetHeight < 1 && (rulebox?.offsetHeight ?? 0) < 1,
      onYield: (top) => pin(Math.ceil(top) + target.over),
      onEnd: letGo,
    },
  );
}

/**
 * A disclosure for the long version of a piece of copy. The arrow button
 * toggles a grid-rows height transition; the body mounts on first open (so the
 * p5 sketch inside never measures a zero-height box) and stays mounted after.
 * Each block inside staggers in on the reader's entrance (fade, 10px rise,
 * defocus) and they all fade out together, with the panel; both are CSS
 * transitions, so a click mid-flight reverses from wherever the blocks are.
 */
export function ReadMore({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [revealed, setRevealed] = useState(false);
  // From the click until the panel's height rests: the moving edge is feathered
  // (read-more.css). A reversal midway keeps it on.
  const [moving, setMoving] = useState(false);
  const id = useId();
  const labelsRef = useRef<HTMLSpanElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const cancelFollowRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const column = toggleRef.current?.closest<HTMLElement>(".wd-reader-column");
    const stop = () => cancelFollowRef.current?.();
    return () => {
      stop();
      column?.style.removeProperty("min-height");
    };
  }, []);
  const items = Children.toArray(children);

  // The underline's length: the longer label's text width, and each label's
  // share of it. Measured on the text spans, which the letters' transforms do
  // not resize, and again when fonts load or the box resizes.
  useLayoutEffect(() => {
    const labels = labelsRef.current;
    if (!labels) return;
    const texts = Array.from(
      labels.querySelectorAll<HTMLElement>(".read-more__text"),
    );
    // Reader resize step (lib/resize-step.ts): widths first, then the vars.
    const step = registerResizeStep({
      targets: texts,
      read() {
        const w = texts.map((t) => parseFloat(getComputedStyle(t).width));
        const max = Math.max(...w);

        return max ? { w, max } : undefined;
      },
      write({ w, max }) {
        labels.style.setProperty("--ul-max", `${max}px`);
        w.forEach((n, i) => {
          labels.style.setProperty(`--ul-r${i}`, String(n / max));
          labels.style.setProperty(`--ul-w${i}`, `${n}px`);
        });
      },
    });
    step.runInitial();
    return () => step.destroy();
  }, []);

  // The copy's own height, for the feather: how much the panel is cutting off is
  // this less the panel. It changes with the width or late content, not as the
  // panel moves.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    const panel = panelRef.current;
    if (!mounted || !body || !panel) return;
    const step = registerResizeStep({
      targets: [body],
      read: () => body.offsetHeight,
      write: (height) => panel.style.setProperty("--rm-body", `${height}px`),
    });
    step.runInitial();
    return () => step.destroy();
  }, [mounted]);

  // The transition's end clears `moving`. This is for a click that starts none:
  // reduced motion, or two clicks between frames.
  useEffect(() => {
    if (!moving) return;
    const id = requestAnimationFrame(() => {
      if (!isMoving(panelRef.current)) setMoving(false);
    });
    return () => cancelAnimationFrame(id);
  }, [moving, open]);

  // Open at rest, no scroll pin is needed. One can be left when another scroll
  // ("↑ Top") ended the follow and the reopen then cancelled its wait. On the
  // state, not transitionend: a reopen before the panel has moved ends none.
  useEffect(() => {
    if (!open || moving) return;
    toggleRef.current
      ?.closest<HTMLElement>(".wd-reader-column")
      ?.style.removeProperty("min-height");
  }, [open, moving]);

  // The blocks mount hidden and only then flip, two frames later, so the first
  // open has a closed style to transition from.
  useEffect(() => {
    if (!open || !mounted || revealed) return;
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setRevealed(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [open, mounted, revealed]);

  return (
    <div
      className="read-more"
      data-open={open ? "" : undefined}
      data-revealed={revealed ? "" : undefined}
      data-moving={moving ? "" : undefined}
      data-settled={open && !moving ? "" : undefined}
    >
      <button
        ref={toggleRef}
        type="button"
        className="read-more__toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setMounted(true);
          cancelFollowRef.current?.();
          if (open) {
            setRevealed(false);
            followCollapse(
              toggleRef.current,
              panelRef.current,
              cancelFollowRef,
            );
          }
          setMoving(true);
          setOpen((o) => !o);
        }}
      >
        <span className="read-more__labels" ref={labelsRef}>
          {[label, "Show less"].map((text, i) => (
            <span
              key={text}
              className="read-more__label"
              aria-hidden={i === (open ? 0 : 1) || undefined}
            >
              <span className="read-more__text">
                {/* The name is read once as a whole; the letters are only for
                    the eye. */}
                <span className="sr-only">{text}</span>
                <span aria-hidden="true">
                  {Array.from(text).map((ch, j, all) => (
                    <span
                      key={j}
                      className="read-more__ch"
                      style={{ "--i": j, "--n": all.length } as CSSProperties}
                    >
                      {ch}
                    </span>
                  ))}
                </span>
              </span>
            </span>
          ))}
          {/* One chevron for both labels: it travels to the end of the visible
              text (--ul-w0 / --ul-w1) and turns over. */}
          <svg
            className="read-more__arrow"
            aria-hidden="true"
            viewBox="0 0 16 16"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 6l4 4 4-4" />
          </svg>
          <span className="read-more__line" aria-hidden="true">
            <span />
          </span>
        </span>
      </button>
      <div className="read-more__rulebox">
        <div className="read-more__rulebox-in">
          {mounted ? (
            <div className="read-more__rule" aria-hidden="true">
              <span />
            </div>
          ) : null}
        </div>
      </div>
      <div
        id={id}
        ref={panelRef}
        className="read-more__panel"
        inert={!open}
        onTransitionEnd={(e) => {
          // A click in the same frame has already started the way back.
          if (e.target === e.currentTarget && !isMoving(e.currentTarget)) {
            setMoving(false);
          }
        }}
      >
        <div className="read-more__inner">
          {mounted ? (
            <div className="read-more__body" ref={bodyRef}>
              {items.map((child, i) => (
                <div
                  key={i}
                  className="read-more__item"
                  style={{ "--i": i, "--n": items.length } as CSSProperties}
                >
                  {child}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
