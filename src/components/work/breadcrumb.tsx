"use client";

import Link from "next/link";
import type { MouseEvent, PointerEvent } from "react";
import { useRef, useState } from "react";
import { GlideCapsule } from "@/components/home/glide-capsule";
import { NAV_ITEM_CLASS } from "@/components/home/nav-item-class";
import { DRAWER_NAV } from "@/lib/drawer-routes";
import { isPhaseSwitching } from "@/lib/theme";
import { ArrowIcon } from "./arrow-icon";
import { useDrawerActions } from "./drawer-actions";
import { Ticker } from "./ticker";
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
   * The page draws its own title (page-header.tsx), so a phone needs no trail:
   * a study keeps one link, "← Work", and an index page keeps nothing, since
   * the title names the page and the bottom dock leads everywhere else. Leave
   * it off where the trail is the only place the page's name shows (the canvas).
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
 *
 * What a phone drops is CSS alone (`data-phone`, breadcrumb.css): the server's
 * markup is the same at every width, so nothing flashes or shifts on hydration,
 * a live resize across 768 just switches, and "← Work" is the trail's own
 * section link, with its action and its focus.
 */
export function Breadcrumb({
  title,
  leave,
  section = "Work",
  titled = false,
}: BreadcrumbProps) {
  const actions = useDrawerActions();
  const reader = title !== undefined;
  const phone = titled ? (reader ? "back" : "none") : undefined;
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
    <div className="wd-breadcrumb" data-phone={phone}>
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

          <li className="breadcrumb-item breadcrumb-parent">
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
                {phone === "back" ? (
                  <>
                    <ArrowIcon direction="left" className="breadcrumb-arrow" />
                    <span className="breadcrumb-back-to">Back to</span>{" "}
                  </>
                ) : null}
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

/**
 * The current segment: past its 240px box the title ticks (ticker.tsx). It
 * stays one `aria-current` element, so assistive tech reads the title once.
 */
function BreadcrumbTitle({ title }: { title: string }) {
  return (
    <Ticker
      as="span"
      text={title}
      part="breadcrumb"
      className={`${NAV_ITEM_CLASS} breadcrumb-current text-on-surface-variant`}
      aria-current="page"
      title={title}
      dir="auto"
    />
  );
}
