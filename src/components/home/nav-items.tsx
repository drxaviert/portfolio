"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { PointerEvent as ReactPointerEvent, RefObject } from "react";
import { useLayoutEffect, useRef, useState } from "react";
import { isPhaseSwitching } from "@/lib/theme";
import { layoutZoom } from "./layout-zoom";
import { GlideCapsule } from "./glide-capsule";
import { StretchCapsule } from "./stretch-capsule";
import { NAV_ITEM_CLASS } from "./nav-item-class";
import "./nav-items.css";
import { DRAWER_NAV } from "@/lib/drawer-routes";

/**
 * Each label's advance width in Work Sans Medium (500), in em, keyed by label.
 * Work Sans loads with `display: swap` over a size-adjusted fallback whose
 * advances differ by 1-3px, so an item sized by its text moves when the font
 * arrives. Each item is instead given its Work Sans width up front (see
 * `reservedWidth`) and the swap only changes glyphs inside a fixed box.
 *
 * To measure a new or renamed label: in the browser, render it at
 * `font: 500 1000px "Work Sans"` and divide its width by 1000. nav-items.test
 * fails when a label has no entry here.
 */
export const NAV_LABEL_EM: Readonly<Record<string, number>> = {
  Work: 2.52925,
  Play: 2.011453,
  About: 2.934,
};

const LINKS = [
  { label: "Work", href: "/work" },
  { label: "Play", href: "/play" },
  { label: "About", href: "/about" },
];

/** Label width plus the item's px-2 (0.5rem a side), in the item's own units. */
function reservedWidth(label: string): string | undefined {
  const em = NAV_LABEL_EM[label];

  return em === undefined ? undefined : `calc(${em}em + 1rem)`;
}

/**
 * Work is current only on its own route. The home page and the prototype are
 * not the work section, so there it keeps the plain resting style and only the
 * Glide hover capsule marks the pointer.
 */
function isCurrent(pathname: string, href?: string): boolean {
  return (
    href !== undefined && (pathname === href || pathname.startsWith(`${href}/`))
  );
}

const CLIPPED_CLASS = "min-w-0 truncate";

const NO_CLIPS: readonly number[] = [];

/**
 * The labels that no longer fit in their item, so only those get the clip that
 * makes `text-overflow` draw the ellipsis. A clipped item rasterises its text
 * differently from an unclipped one, so a label that fits keeps its exact
 * resting pixels; the label still comes from its own width, and the capsule
 * measures the item's real box either way.
 */
function useClippedLabels(
  items: RefObject<(HTMLElement | null)[]>,
  count: number,
): readonly number[] {
  const [clipped, setClipped] = useState<readonly number[]>(NO_CLIPS);

  useLayoutEffect(() => {
    let alive = true;
    // Once every font request has settled (loaded or failed) the gate opens, so
    // a font that errors cannot leave the clip check off for good.
    let settled = false;

    const check = () => {
      if (!alive) return;
      // Items are sized for Work Sans, so the fallback's wider glyphs would
      // read as overflow and flash an ellipsis. Judge only the real font.
      if (
        !settled &&
        document.fonts &&
        !document.fonts.check('500 16px "Work Sans"')
      ) {
        return;
      }

      const next: number[] = [];
      for (let index = 0; index < count; index += 1) {
        const node = items.current[index];
        if (!node) continue;

        // The text's own width, which a clip does not shrink, against the room
        // the item's padding leaves. Measuring the item's overflow instead
        // would clear the clip that hides it and flip back every frame.
        const range = document.createRange();
        range.selectNodeContents(node);
        // jsdom has no Range metrics; the item's own scroll width is the same
        // number there (and 0 either way, so nothing clips in tests).
        const text =
          typeof range.getBoundingClientRect === "function"
            ? range.getBoundingClientRect().width / layoutZoom(node)
            : node.scrollWidth;
        const style = window.getComputedStyle(node);
        const padding =
          (Number.parseFloat(style.paddingLeft) || 0) +
          (Number.parseFloat(style.paddingRight) || 0);
        const room = node.clientWidth - padding;

        if (text > room + 1) next.push(index);
      }

      setClipped((previous) =>
        previous.length === next.length &&
        previous.every((value, index) => value === next[index])
          ? previous
          : next,
      );
    };

    const observer = new ResizeObserver(check);
    for (const node of items.current) {
      if (node) observer.observe(node);
    }
    // A font swap changes every label's width, and the observer cannot see it.
    document.fonts?.ready.then(() => {
      settled = true;
      check();
    });
    document.fonts?.addEventListener?.("loadingdone", check);
    check();

    return () => {
      alive = false;
      observer.disconnect();
      document.fonts?.removeEventListener?.("loadingdone", check);
    };
  }, [items, count]);

  return clipped;
}

/**
 * The whole interactive run: the three labels, the divider and the glyph,
 * inside one positioning box so a single capsule can travel between them all.
 *
 * Each label links to its section; the glyph links to the design system.
 */
export function NavItems() {
  const itemRefs = useRef<(HTMLElement | null)[]>([]);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const clipped = useClippedLabels(itemRefs, LINKS.length);
  const pathname = usePathname();
  const routeIndex = LINKS.findIndex((link) => isCurrent(pathname, link.href));
  // A click starts the slide at once instead of after the route has resolved
  // (a cold route takes hundreds of ms, long enough that the hover pill has
  // already settled on the item and the slide reads as nothing). The claim
  // is retired as soon as the pathname changes.
  const [claim, setClaim] = useState<{ index: number; at: string } | null>(
    null,
  );

  // The committed route retires the claim. Reset during render, not in an
  // effect, so the committed frame never pairs a stale claim with a new route.
  if (claim !== null && claim.at !== pathname) setClaim(null);

  const currentIndex = claim !== null ? claim.index : routeIndex;

  function enter(index: number, event: ReactPointerEvent<HTMLElement>) {
    if (event.pointerType === "touch") return;

    setHoverIndex(index);
  }

  return (
    <div
      className="nav-run relative flex min-w-0 items-center"
      onPointerLeave={() => {
        // A theme crossfade snapshots the page and the live document stops
        // receiving hit tests for its length, so this is not a real leave.
        if (isPhaseSwitching()) return;

        setHoverIndex(null);
      }}
    >
      {/* The active pill: one capsule that travels to the current route's item
          and fades out where no item is current (home). It sits under the
          hover pill, which stacks on top as the picker's hover does over its
          selection. */}
      <StretchCapsule
        items={itemRefs}
        target={Math.max(currentIndex, 0)}
        visible={currentIndex >= 0}
      />
      <GlideCapsule
        items={itemRefs}
        target={hoverIndex ?? 0}
        visible={hoverIndex !== null && hoverIndex !== currentIndex}
      />

      {LINKS.map((link, index) => {
        const current = isCurrent(pathname, link.href);
        const classes = [
          NAV_ITEM_CLASS,
          current
            ? "bg-surface-container text-on-surface"
            : "text-on-surface-variant",
        ].join(" ");
        const ref = (node: HTMLElement | null) => {
          itemRefs.current[index] = node;
        };

        // "Work" opens the index sheet; the logo goes home. In the reader, the
        // nav's click capture consumes both and plays the reverse morph; the
        // placeholders keep holding the page.
        //
        // A label longer than the bar allows gets an ellipsis instead of
        // wrapping out of the 32px item; `aria-label` keeps the whole string.
        // A label that fits stays bare text, so its resting pixels are the
        // shipped ones.
        const label = clipped.includes(index) ? (
          <span className={CLIPPED_CLASS}>{link.label}</span>
        ) : (
          link.label
        );

        return link.href ? (
          <Link
            key={link.label}
            href={link.href}
            {...DRAWER_NAV}
            ref={ref}
            aria-label={link.label}
            aria-current={current ? "page" : undefined}
            onPointerEnter={(event) => enter(index, event)}
            onClick={(event) => {
              // A modified or non-primary click does not navigate this tab.
              if (
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
              ) {
                return;
              }

              setClaim({ index, at: pathname });
            }}
            style={{ width: reservedWidth(link.label) }}
            className={`no-underline ${classes}`}
          >
            {label}
          </Link>
        ) : (
          <button
            key={link.label}
            type="button"
            ref={ref}
            aria-label={link.label}
            onPointerEnter={(event) => enter(index, event)}
            style={{ width: reservedWidth(link.label) }}
            // Preflight already resets font, colour, background, border and
            // padding; these three still differ from an anchor's UA style.
            className={`${classes} appearance-none cursor-pointer text-start`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
