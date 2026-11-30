"use client";

import Link from "next/link";
import type { MouseEvent, PointerEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { GlideCapsule } from "@/components/home/glide-capsule";
import { NAV_ITEM_CLASS } from "@/components/home/nav-item-class";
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
};

/**
 * The drawer's one way back, shared by the index and every study.
 *
 * The segments are the home nav's items down to the class names: the same
 * 32px box, 8px padding, 8px radius, 16px/500 label and `on-surface-variant` →
 * `on-surface` colour. Links keep the nav's 500 and no underline; the current
 * segment keeps that weight too and is marked by its `on-surface` ink plus the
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
    <div className="wd-breadcrumb">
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
                className={`${NAV_ITEM_CLASS} text-on-surface`}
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

/** Pixels per second the title travels, and the bounds on one pass. */
const SLIDE_SPEED = 40;
const SLIDE_MIN_MS = 800;
const SLIDE_MAX_MS = 6000;
/** How long the title rests at each end before it travels. */
const HOLD_MS = 1500;
const SLIDE_EASE = "cubic-bezier(0.45, 0, 0.55, 1)";
const FADE_PX = 32;

/**
 * The current segment. When the title is wider than its 240px box the end is
 * softened by a mask, and a loop slides the text to its end and back so the
 * whole name is seen without any input: hold at the start (fade on the right),
 * slide, hold at the end (fade on the left), slide back. It stays one
 * `aria-current` element carrying the full title, so assistive tech reads the
 * whole name whatever is on screen. Reduced motion keeps the fade and no loop.
 */
function BreadcrumbTitle({ title }: { title: string }) {
  const clipRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);

  useEffect(() => {
    const clip = clipRef.current;
    const text = textRef.current;
    if (!clip || !text) return;

    const measure = () => {
      const distance = text.offsetWidth - clip.clientWidth;
      setShift(distance > 1 ? Math.ceil(distance) : 0);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(clip);
    observer.observe(text);

    return () => observer.disconnect();
  }, [title]);

  // One loop per overflow amount: a resize that changes `shift` cancels it and
  // starts a fresh one from the resting state.
  useEffect(() => {
    const clip = clipRef.current;
    const text = textRef.current;
    if (!clip || !text || shift === 0) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches || typeof text.animate !== "function") return;

    const slide = Math.min(
      SLIDE_MAX_MS,
      Math.max(SLIDE_MIN_MS, (shift / SLIDE_SPEED) * 1000),
    );
    const total = HOLD_MS * 2 + slide * 2;
    const offsets = [
      0,
      HOLD_MS / total,
      (HOLD_MS + slide) / total,
      (HOLD_MS * 2 + slide) / total,
      1,
    ];
    const timing: KeyframeAnimationOptions = {
      duration: total,
      iterations: Infinity,
    };
    const hold = "linear";
    const easings = [hold, SLIDE_EASE, hold, SLIDE_EASE];
    const frames = (values: string[], property: string): Keyframe[] =>
      values.map((value, i) => ({
        [property]: value,
        offset: offsets[i],
        easing: easings[i],
      }));
    const at = (start: string, end: string) => [start, start, end, end, start];
    const none = "0px";
    const x = `${-shift}px`;

    const animations = [
      text.animate(
        frames(at("translateX(0px)", `translateX(${x})`), "transform"),
        timing,
      ),
      clip.animate(frames(at(none, `${FADE_PX}px`), "--fade-start"), timing),
      clip.animate(frames(at(`${FADE_PX}px`, none), "--fade-end"), timing),
    ];

    const sync = () =>
      animations.forEach((a) => (document.hidden ? a.pause() : a.play()));
    document.addEventListener("visibilitychange", sync);

    return () => {
      document.removeEventListener("visibilitychange", sync);
      animations.forEach((a) => a.cancel());
    };
  }, [shift]);

  return (
    <span
      className={`${NAV_ITEM_CLASS} breadcrumb-current text-on-surface`}
      aria-current="page"
      title={title}
      dir="auto"
      data-overflow={shift > 0 || undefined}
    >
      <span ref={clipRef} className="breadcrumb-clip">
        <span ref={textRef} className="breadcrumb-text">
          {title}
        </span>
      </span>
    </span>
  );
}
