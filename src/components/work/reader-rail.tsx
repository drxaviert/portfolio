"use client";

import { useRef, useSyncExternalStore, type RefObject } from "react";
import { tweenScrollTop } from "@/components/motion/scroll-tween";
import { READER_SCROLL_ID, READER_TITLE_ID } from "./parts";
import { useShowTop } from "./use-show-top";
import { INDEX_SCROLL_ID, INDEX_TITLE_ID } from "./work-index-ids";

/**
 * The reader's reach-to-top controls. The way back to the index is the shared
 * Breadcrumb above the article (breadcrumb.tsx), on every width; these are only
 * the second half of the old pair: "↑ Top" in the desktop margin rail and the
 * thumb-reach button at the panel's foot below 1024px.
 */

function ArrowIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M10 16.5v-13M5 8.5l5-5 5 5" />
    </svg>
  );
}

/** The panel's scroll container, which exists by the time the browser runs. */
function useScrollEl(scrollId: string): HTMLElement | null {
  return useSyncExternalStore(
    subscribeToMount,
    () => document.getElementById(scrollId),
    () => null,
  );
}

/**
 * The study is server-rendered, so the rail cannot hold a ref to the scroll
 * container. It reads the element from the document instead: the store never
 * changes, so one notification on subscribe is enough to re-read it once the
 * panel is in the DOM.
 */
function subscribeToMount(onStoreChange: () => void) {
  onStoreChange();

  return () => {};
}

/** Back to the top of the panel, then focus back on its title. */
function scrollToTop(scrollEl: HTMLElement | null, titleId: string) {
  if (!scrollEl) return;

  // The site's shared ease-in-out tween (motion/scroll-tween.ts), not the
  // browser's native smooth scroll; reduced motion jumps inside it.
  tweenScrollTop(scrollEl, 0);
  document.getElementById(titleId)?.focus({ preventScroll: true });
}

function TopButton({
  buttonRef,
  className,
  visible,
  onClick,
  text = false,
}: {
  buttonRef: RefObject<HTMLButtonElement | null>;
  className: string;
  visible: boolean;
  onClick: () => void;
  /** The desktop rail names the control; the thumb button is icon-only. */
  text?: boolean;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label="Back to top"
      className={className}
      data-visible={visible}
      inert={!visible}
      onClick={onClick}
    >
      <ArrowIcon />
      {text ? "Top" : null}
    </button>
  );
}

/**
 * The desktop rail's "↑ Top", sticky near the foot of the panel. The reader's
 * ids are the default; the index-style panels pass their own.
 */
export function ReaderRail({
  scrollId = READER_SCROLL_ID,
  titleId = READER_TITLE_ID,
  screens = 1,
}: {
  scrollId?: string;
  titleId?: string;
  /** How far down, in panel heights, before it shows (useShowTop). */
  screens?: number;
}) {
  const scrollEl = useScrollEl(scrollId);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const visible = useShowTop(scrollEl, screens, buttonRef);

  return (
    <TopButton
      buttonRef={buttonRef}
      className="wd-rail-top"
      visible={visible}
      onClick={() => scrollToTop(scrollEl, titleId)}
      text
    />
  );
}

/**
 * The same "↑ Top" for the index-style panels (/work, About, Play, Design
 * system), in the right margin of their column. It fades in after about a screen
 * of scroll, clamped to the panel's scroll range (see useShowTop).
 */
export function IndexRail() {
  return (
    <div className="wd-rail wd-index-rail">
      <ReaderRail
        scrollId={INDEX_SCROLL_ID}
        titleId={INDEX_TITLE_ID}
        screens={1}
      />
    </div>
  );
}

/** Below 1024px: the 44px "↑ Top" target in the panel's bottom-right corner. */
export function ReaderMobileActions() {
  const scrollEl = useScrollEl(READER_SCROLL_ID);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const visible = useShowTop(scrollEl, 1, buttonRef);

  return (
    <div className="wd-reader-actions">
      <TopButton
        buttonRef={buttonRef}
        className="wd-reader-action"
        visible={visible}
        onClick={() => scrollToTop(scrollEl, READER_TITLE_ID)}
      />
    </div>
  );
}
