"use client";

import Link from "next/link";
import type { MouseEvent, PointerEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { GlideCapsule } from "@/components/home/glide-capsule";
import { NAV_ITEM_CLASS } from "@/components/home/nav-item-class";
import { DRAWER_NAV } from "@/lib/drawer-routes";
import { registerResizeStep } from "@/lib/resize-step";
import { isPhaseSwitching } from "@/lib/theme";
import { useDrawerActions } from "./drawer-actions";
import "@/components/home/nav-items.css";
import "./breadcrumb.css";

export type BreadcrumbProps = {
  /** The section the drawer is showing; the middle segment. Defaults to Work. */
  section?: string;
  /** The study's title. Omit on the /work index. */
  title?: string;
  /**
   * Runs the study's own exit before the drawer acts: `go` is the drawer
   * action, called once the exit has played (each tile fades in place).
   */
  leave?: (go: () => void) => void;
  /**
   * The page draws its own title right under the trail (page-header.tsx). On a
   * phone the trail then stops at the parent: repeating the title above itself
   * cost the row and, for a long one, a ticker. Leave it off where the trail is
   * the only place the page's name shows (/work, the canvas).
   */
  titled?: boolean;
};

/**
 * The drawer's one way back, shared by the index and every study.
 *
 * The segments are the home nav's items down to the class names: the same
 * 32px box, 8px padding, 8px radius, 16px/500 label and `on-surface-variant` →
 * `on-surface` colour. Links keep the nav's 500 and no underline; the current
 * segment keeps that weight and Home's `on-surface-variant` ink, marked only by the
 * 1px underline in breadcrumb.css. The same GlideCapsule runs underneath, so
 * hovering between Home and Work uses the nav's spring pair and the same 0.55 fill;
 * reduced motion drops the travel and crossfades the nav's item fill instead.
 *
 * The actions are the drawer's own, never a route push: on the index Home runs
 * Esc's `exit` (generation + burst guards); in a study Home closes the whole
 * drawer and Work runs `stepBack` (the browser-Back path that keeps the panel
 * and restores the index's scroll). A modified click follows the href.
 */
export function Breadcrumb({
  title,
  leave,
  section = "Work",
  titled = false,
}: BreadcrumbProps) {
  const actions = useDrawerActions();
  const reader = title !== undefined;
  const itemRefs = useRef<(HTMLElement | null)[]>([]);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const after = (go: (() => void) | undefined) =>
    go && leave ? () => leave(go) : go;
  const homeAction = after(
    actions ? (reader ? () => void actions.close() : actions.exit) : undefined,
  );
  const workAction = after(reader ? actions?.stepBack : undefined);

  function onLinkClick(
    event: MouseEvent<HTMLAnchorElement>,
    action?: () => void,
  ) {
    if (!action) return;
    if (event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    event.preventDefault();
    action();
  }

  function enter(index: number, event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "touch") return;

    setHoverIndex(index);
  }

  function leaveRun() {
    // A theme crossfade snapshots the page and the live document stops
    // receiving hit tests for its length, so this is not a real leave.
    if (isPhaseSwitching()) return;

    setHoverIndex(null);
  }

  return (
    <div className="wd-breadcrumb" data-titled={titled || undefined}>
      <nav
        aria-label="Breadcrumb"
        className="breadcrumb-nav"
        onPointerLeave={leaveRun}
      >
        <GlideCapsule
          items={itemRefs}
          target={hoverIndex ?? 0}
          visible={hoverIndex !== null}
        />

        <ol className="breadcrumb-list">
          <li className="breadcrumb-item">
            <Link
              href="/"
              {...DRAWER_NAV}
              ref={(node) => {
                itemRefs.current[0] = node;
              }}
              className={`no-underline ${NAV_ITEM_CLASS} text-on-surface-variant`}
              onPointerEnter={(event) => enter(0, event)}
              onClick={(event) => onLinkClick(event, homeAction)}
            >
              Home
            </Link>
          </li>

          <li className="breadcrumb-sep" aria-hidden="true">
            /
          </li>

          <li className="breadcrumb-item">
            {reader ? (
              <Link
                href={`/${section.toLowerCase()}`}
                {...DRAWER_NAV}
                ref={(node) => {
                  itemRefs.current[1] = node;
                }}
                className={`no-underline ${NAV_ITEM_CLASS} text-on-surface-variant`}
                onPointerEnter={(event) => enter(1, event)}
                onClick={(event) => onLinkClick(event, workAction)}
              >
                {section}
              </Link>
            ) : (
              <span
                className={`${NAV_ITEM_CLASS} text-on-surface-variant`}
                aria-current="page"
              >
                {section}
              </span>
            )}
          </li>

          {reader ? (
            <>
              <li className="breadcrumb-sep" aria-hidden="true">
                /
              </li>
              <li className="breadcrumb-item">
                <BreadcrumbTitle title={title} />
              </li>
            </>
          ) : null}
        </ol>
      </nav>
    </div>
  );
}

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

/**
 * The current segment. When the title is wider than its 240px box it becomes a
 * ticker: the text is rendered twice, 32px apart, and the track slides left by
 * exactly one copy plus the gap at a constant speed, so the second copy lands
 * where the first began and the loop has no seam. Both edges fade while it
 * moves. It stays one `aria-current` element and the copy is aria-hidden, so
 * assistive tech reads the title once. Reduced motion keeps a single text and
 * the right fade only.
 */
function BreadcrumbTitle({ title }: { title: string }) {
  const clipRef = useRef<HTMLSpanElement>(null);
  const trackRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(0);
  const [overflowing, setOverflowing] = useState(false);
  const [measured, setMeasured] = useState(false);
  const [reduced, setReduced] = useState(true);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(query.matches);

    sync();
    query.addEventListener("change", sync);

    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const clip = clipRef.current;
    const text = textRef.current;
    if (!clip || !text) return;

    // The reader's shared resize step (lib/resize-step.ts): both computed
    // widths are read first, then the three states are set together.
    const step = registerResizeStep({
      targets: [clip, text],
      read: () => ({
        textWidth: layoutWidth(text),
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
  }, [title]);

  const ticking = overflowing && !reduced;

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

    const sync = () =>
      animations.forEach((a) => (document.hidden ? a.pause() : a.play()));
    document.addEventListener("visibilitychange", sync);

    return () => {
      document.removeEventListener("visibilitychange", sync);
      animations.forEach((a) => a.cancel());
    };
  }, [ticking, width]);

  return (
    <span
      className={`${NAV_ITEM_CLASS} breadcrumb-current text-on-surface-variant`}
      aria-current="page"
      title={title}
      dir="auto"
      data-overflow={overflowing || undefined}
      data-measured={measured || undefined}
    >
      <span ref={clipRef} className="breadcrumb-clip">
        <span ref={trackRef} className="breadcrumb-track">
          <span ref={textRef} className="breadcrumb-text">
            {title}
          </span>
          {ticking ? (
            <span className="breadcrumb-text" aria-hidden="true">
              {title}
            </span>
          ) : null}
        </span>
      </span>
    </span>
  );
}
