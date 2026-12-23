"use client";

import { useEffect, useRef, useState } from "react";
import type { HTMLAttributes } from "react";
import { registerResizeStep } from "@/lib/resize-step";
import "./ticker.css";

/** Constant speed of the ticker, in pixels per second. */
const TICKER_SPEED = 30;
/** The space between the end of one copy and the start of the next. */
const TICKER_GAP = 32;
/** One-time rest at the start of the first run, before the ticker moves. */
const TICKER_HOLD_MS = 1500;
const FADE_PX = 24;

/**
 * An element's layout width in CSS pixels, fractional and unscaled. offsetWidth
 * rounds to an integer, which leaves the loop up to half a pixel off; a
 * bounding rect is fractional but includes the drawer's scale transform. The
 * computed width is both: it is the used width before any transform.
 */
function layoutWidth(el: HTMLElement) {
  const width = parseFloat(getComputedStyle(el).width);

  return Number.isFinite(width) ? width : el.offsetWidth;
}

type TickerProps = Omit<HTMLAttributes<HTMLElement>, "children"> & {
  as: "span" | "dd";
  text: string;
  /** Adds `<part>-clip`, `-track` and `-text` for the host's own styling. */
  part?: string;
  /** Also rest while scrolled out of view (a fact deep in a long study). */
  restsOffScreen?: boolean;
  /** A media query under which it never moves: the right fade alone. */
  stillWhen?: string;
};

/**
 * One line of text that becomes a ticker when it is wider than its box, shared
 * by the breadcrumb's title and a study's facts. The text is rendered twice,
 * 32px apart, and the track slides left by exactly one copy plus the gap at a
 * constant speed, so the second copy lands where the first began and the loop
 * has no seam. Both edges fade while it moves. The copy is aria-hidden, so
 * assistive tech reads the text once. A text that fits is one still copy with
 * no mask. Reduced motion never starts it; the host's CSS decides how the whole
 * text shows then (`stillWhen` stills it the same way). It rests while the tab is hidden and, if asked, while off screen.
 */
export function Ticker({
  as: Host,
  text,
  part,
  restsOffScreen = false,
  stillWhen,
  className = "",
  ...rest
}: TickerProps) {
  const clipRef = useRef<HTMLSpanElement>(null);
  const trackRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(0);
  const [overflowing, setOverflowing] = useState(false);
  const [measured, setMeasured] = useState(false);
  const [still, setStill] = useState(true);

  useEffect(() => {
    // No matchMedia (some test DOMs): stay still.
    const reduce = "(prefers-reduced-motion: reduce)";
    const query = window.matchMedia?.(
      stillWhen ? `${reduce}, ${stillWhen}` : reduce,
    );
    if (!query) return;

    const sync = () => setStill(query.matches);

    sync();
    query.addEventListener("change", sync);

    return () => query.removeEventListener("change", sync);
  }, [stillWhen]);

  useEffect(() => {
    const clip = clipRef.current;
    const copy = textRef.current;
    if (!clip || !copy) return;

    // The reader's shared resize step (lib/resize-step.ts): both computed
    // widths are read first, then the three states are set together.
    const step = registerResizeStep({
      targets: [clip, copy],
      read: () => ({
        textWidth: layoutWidth(copy),
        clipWidth: layoutWidth(clip),
      }),
      write({ textWidth, clipWidth }) {
        setWidth(textWidth);
        setOverflowing(textWidth - clipWidth > 1);
        setMeasured(true);
      },
    });

    step.runInitial();

    return () => step.destroy();
  }, [text]);

  const ticking = overflowing && !still;

  // One ticker per text width: a resize that changes it cancels the run and
  // starts a fresh one, so the loop distance always matches the copy.
  useEffect(() => {
    const clip = clipRef.current;
    const track = trackRef.current;
    if (!clip || !track || !ticking || typeof track.animate !== "function") {
      return;
    }

    const distance = width + TICKER_GAP;
    const duration = (distance / TICKER_SPEED) * 1000;
    const animations = [
      track.animate(
        [
          { transform: "translateX(0)" },
          { transform: `translateX(${-distance}px)` },
        ],
        {
          delay: TICKER_HOLD_MS,
          duration,
          easing: "linear",
          iterations: Infinity,
        },
      ),
      // The left fade arrives as the ticker starts moving.
      clip.animate(
        [{ "--fade-start": "0px" }, { "--fade-start": `${FADE_PX}px` }],
        {
          delay: TICKER_HOLD_MS,
          duration: 300,
          easing: "ease-out",
          fill: "both",
        },
      ),
    ];

    let onScreen = true;
    const sync = () =>
      animations.forEach((a) =>
        document.hidden || !onScreen ? a.pause() : a.play(),
      );
    document.addEventListener("visibilitychange", sync);
    const seen =
      !restsOffScreen || typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver((entries) => {
            onScreen = entries[entries.length - 1].isIntersecting;
            sync();
          });
    seen?.observe(clip);

    return () => {
      seen?.disconnect();
      document.removeEventListener("visibilitychange", sync);
      animations.forEach((a) => a.cancel());
    };
  }, [ticking, width, restsOffScreen]);

  const partClass = (name: string) =>
    part ? `wd-ticker-${name} ${part}-${name}` : `wd-ticker-${name}`;

  return (
    <Host
      {...rest}
      className={`wd-ticker ${className}`.trim()}
      data-overflow={overflowing || undefined}
      data-measured={measured || undefined}
    >
      <span ref={clipRef} className={partClass("clip")}>
        <span ref={trackRef} className={partClass("track")}>
          <span ref={textRef} className={partClass("text")}>
            {text}
          </span>
          {ticking ? (
            <span className={partClass("text")} aria-hidden="true">
              {text}
            </span>
          ) : null}
        </span>
      </span>
    </Host>
  );
}
