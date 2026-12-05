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
import "./read-more.css";

/** A CSS cubic-bezier(x1, y1, x2, y2) as a function of time fraction. */
function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const bez = (a: number, b: number, t: number) =>
    3 * a * (1 - t) * (1 - t) * t + 3 * b * (1 - t) * t * t + t * t * t;
  const slope = (a: number, b: number, t: number) =>
    3 * a * (1 - t) * (1 - t) + 6 * (b - a) * (1 - t) * t + 3 * (1 - b) * t * t;
  return (x: number) => {
    if (x <= 0 || x >= 1) return Math.min(1, Math.max(0, x));
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = bez(x1, x2, t) - x;
      const d = slope(x1, x2, t);
      if (Math.abs(err) < 1e-6 || Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 20 && Math.abs(bez(x1, x2, t) - x) > 1e-6; i++) {
      if (bez(x1, x2, t) < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return bez(y1, y2, t);
  };
}

/**
 * Scrolls the reader back for the whole length of the collapse. The closing
 * panel shrinks the page, and the browser clamps scrollTop to the new maximum,
 * which ends a scroll tied to the panel's height early (the page fits the
 * viewport long before the panel is closed). So the scroll is its own tween:
 * the reader column is pinned at its current height (min-height) so the maximum
 * scroll cannot fall under the tween, scrollTop runs from where it was to
 * min(start, maximum after collapse) on the panel's own duration and
 * cubic-bezier (read from its computed transition, so the two cannot drift),
 * and the pin is released once both are done. At release the final scrollTop is
 * within the new maximum, so releasing moves nothing. The user's wheel, touch,
 * key or pointer, a reopen or unmount cancels (and releases). Reduced motion
 * has no panel transition, so the browser's own clamp is already the instant
 * result and nothing runs.
 */
function followCollapse(
  toggle: HTMLElement | null,
  panel: HTMLElement | null,
  cancelRef: { current: (() => void) | null },
) {
  const scroller = toggle?.closest<HTMLElement>(".wd-reader-scroll");
  const column = scroller?.querySelector<HTMLElement>(".wd-reader-column");
  if (!scroller || !column || !panel) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const h0 = panel.offsetHeight;
  const start = scroller.scrollTop;
  if (h0 <= 0 || start <= 0) return;
  const startMax = scroller.scrollHeight - scroller.clientHeight;
  const final = Math.min(start, Math.max(0, startMax - h0));
  if (final >= start) return;

  column.style.minHeight = `${column.offsetHeight}px`;

  let raf = 0;
  const events = ["wheel", "touchstart", "keydown", "pointerdown"];
  const stop = () => {
    cancelAnimationFrame(raf);
    for (const type of events) window.removeEventListener(type, stop, true);
    column.style.minHeight = "";
    cancelRef.current = null;
  };
  for (const type of events)
    window.addEventListener(type, stop, { capture: true, passive: true });
  cancelRef.current = stop;

  // Start on the first frame after React commits the close, the frame the CSS
  // transition starts on.
  let t0 = 0;
  let duration = 700;
  let ease = (x: number) => x;
  const tick = (now: number) => {
    if (!t0) {
      t0 = now;
      const cs = getComputedStyle(panel);
      duration = parseFloat(cs.transitionDuration) * 1000 || duration;
      const m = /cubic-bezier\(([^)]+)\)/.exec(cs.transitionTimingFunction);
      const p = m?.[1].split(",").map(Number);
      if (p?.length === 4) ease = cubicBezier(p[0], p[1], p[2], p[3]);
    }
    const elapsed = now - t0;
    const x = Math.min(1, elapsed / duration);
    scroller.scrollTop = start + (final - start) * ease(x);
    if (x >= 1 && (panel.offsetHeight < 1 || elapsed > duration + 400)) {
      scroller.scrollTop = final;
      stop();
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}

/**
 * A disclosure for the long version of a piece of copy. The arrow button
 * toggles a grid-rows height transition; the body mounts on first open (so the
 * p5 sketch inside never measures a zero-height box) and stays mounted after.
 * Each block inside staggers in on the reader's entrance (fade, 10px rise,
 * defocus) and back out in reverse; they are CSS transitions, so a click
 * mid-flight reverses from wherever the blocks are.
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
  const [settled, setSettled] = useState(false);
  const id = useId();
  const labelsRef = useRef<HTMLSpanElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelFollowRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cancelFollowRef.current?.(), []);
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
    const measure = () => {
      const w = texts.map((t) => parseFloat(getComputedStyle(t).width));
      const max = Math.max(...w);
      if (!max) return;
      labels.style.setProperty("--ul-max", `${max}px`);
      w.forEach((n, i) => {
        labels.style.setProperty(`--ul-r${i}`, String(n / max));
        labels.style.setProperty(`--ul-w${i}`, `${n}px`);
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    texts.forEach((t) => ro.observe(t));
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, []);

  // The blocks mount hidden and only then flip, two frames later, so the first
  // open has a closed style to transition from.
  useEffect(() => {
    if (!open || !mounted) return;
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setRevealed(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [open, mounted]);

  return (
    <div
      className="read-more"
      data-open={open ? "" : undefined}
      data-revealed={revealed ? "" : undefined}
      data-settled={settled ? "" : undefined}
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
          setSettled(false);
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
      <div
        id={id}
        ref={panelRef}
        className="read-more__panel"
        inert={!open}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget && open) setSettled(true);
        }}
      >
        <div className="read-more__inner">
          {mounted ? (
            <>
              <div className="read-more__rule" aria-hidden="true">
                <span />
              </div>
              <div className="read-more__body">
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
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
