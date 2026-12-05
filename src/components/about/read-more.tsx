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

/**
 * Scrolls the reader in step with the panel closing, so collapsing never makes
 * the browser clamp scrollTop in one frame. The content under the toggle shrinks
 * by the panel's height h0, so scrollTop may be at most finalMax + h (and never
 * below 0 once the page is shorter than the viewport). Each frame
 * scrollTop is set to start + (final - start) * (1 - h / h0): linear in the
 * panel's live height, so it rides the collapse's own easing, always sits under
 * that ceiling (equal at h = h0, at h = 0 it is final) and is never clamped. All
 * values are the scroller's own layout units (offsetHeight, scrollHeight), so
 * the drawer's zoom cancels. The user's wheel, touch, key or pointer, a reopen
 * or unmount hands scrolling back; reduced motion collapses at once, so the first
 * frame already lands on final.
 */
function followCollapse(
  toggle: HTMLElement | null,
  panel: HTMLElement | null,
  cancelRef: { current: (() => void) | null },
) {
  const scroller = toggle?.closest<HTMLElement>(".wd-reader-scroll");
  if (!scroller || !panel) return;
  const h0 = panel.offsetHeight;
  const start = scroller.scrollTop;
  if (h0 <= 0 || start <= 0) return;
  const startMax = scroller.scrollHeight - scroller.clientHeight;
  const finalMax = Math.max(0, startMax - h0);
  const final = Math.min(start, finalMax);
  if (final >= start) return;
  const arrive = Math.min(1, (startMax - final) / h0);

  let raf = 0;
  const stop = () => {
    cancelAnimationFrame(raf);
    for (const type of ["wheel", "touchstart", "keydown", "pointerdown"])
      window.removeEventListener(type, stop, true);
    cancelRef.current = null;
  };
  for (const type of ["wheel", "touchstart", "keydown", "pointerdown"])
    window.addEventListener(type, stop, { capture: true, passive: true });
  cancelRef.current = stop;

  const t0 = performance.now();
  const tick = () => {
    const progress = 1 - Math.min(1, Math.max(0, panel.offsetHeight / h0));
    // The page never gets shorter than the viewport, so the ceiling
    // (startMax - progress * h0) reaches the final scroll at progress
    // arrive = (startMax - final) / h0, before the panel is fully closed. The
    // scroll eases (smoothstep, zero velocity at both ends) over 0..arrive so it
    // lands softly exactly as the ceiling meets it; the min() is a safety net.
    const u = Math.min(1, progress / arrive);
    const eased = u * u * (3 - 2 * u);
    scroller.scrollTop = Math.min(
      start + (final - start) * eased,
      Math.max(0, startMax - progress * h0),
    );
    if (progress >= 1 || performance.now() - t0 > 2000) {
      scroller.scrollTop = final;
      stop();
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  tick();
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
