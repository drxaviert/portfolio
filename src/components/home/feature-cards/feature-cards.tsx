"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { AXIS } from "@/components/home/carousel/carousel-math";
import type { Orientation } from "@/components/home/carousel/carousel-math";
import { DEFAULT_SETTINGS } from "@/components/home/carousel/carousel-settings";
import type { CarouselItem } from "@/components/home/carousel/home-carousel";
import { guardHome } from "@/components/home/home-cover";
import { HomeLayout } from "@/components/home/home-layout";
import { CAROUSEL_STEP_START, stepRunMs } from "@/components/home/step-events";
import { useReducedMotion } from "@/components/home/use-reduced-motion";
import {
  OVERLAY_CLOSING_EVENT,
  OVERLAY_OPENED_EVENT,
} from "@/components/work/overlay-exit";
import { WarmReader } from "@/components/work/warm-reader";
import { mq } from "@/lib/breakpoints";
import { canHover, isHoverPointer } from "@/lib/hover-capable";
import "@/components/home/home-entrance.css";
import {
  clearFrames,
  Face,
  FeatureCardsReady,
  posterAhead,
  posterNear,
  resetClip,
} from "./face";
import type { Cover } from "./face";
import "./feature-cards.css";

function subscribeWide(onChange: () => void) {
  const query = window.matchMedia(mq.md);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

type Target = {
  key: string;
  element: HTMLElement;
  /** The study's slug (`data-item` on its slide): the key into `covers`. */
  id: string;
  /** A carousel card, or the stacked featured card below md. */
  kind: "slide" | "stacked";
  /**
   * The card in the first slot, which shows the main composition: the inset, the
   * caption strip and the title. A seam copy counts, so the card that enters
   * through the seam is already main when it lands (pf-3x9.62).
   */
  lead: boolean;
  /** A seam copy: it mounts mid-step, so it flips into main after its first frame. */
  ghost: boolean;
  /**
   * A card that may decode a clip: any real copy (a slide or its seam copy), not
   * a blur layer or the hover peek's copy. Whether it does is `active` below.
   */
  eligible: boolean;
  /** Occupies the first slot, seam copy included: the clip that must be playing. */
  front: boolean;
  /**
   * A card the user is likely to hover or click next: a visible side card or the
   * peek copy. Its clip is fetched ahead (see the preload effect).
   */
  near: boolean;
  /** The hover peek's copy of the previous card: it plays only while hovered. */
  peek: boolean;
  /** Its poster is needed soon (posterNear in face.tsx); else it is deferred. */
  posterNear: boolean;
  /** Within a step's reach (posterAhead). */
  posterAhead: boolean;
};

/**
 * The card that was in front keeps its <video> element for the length of the run
 * that took it away plus HOLD_MARGIN_MS (holdFor: 1100 ms after a one-card step,
 * 1370 ms after a three-card one), at most KEEP_FORMER of them, but paused from
 * the step's first frame (pf-3x9.62): a clip that leaves the main slot stops as
 * it shrinks. Keeping the element is what lets a card brought back within the
 * window play on with no remount, no seek and no blank frame (pf-3x9.54). A card
 * that becomes the front mounts at once unless the front has been changing
 * faster than MOUNT_QUIET_MS (a held key), when mounting waits for it to settle.
 * That keeps two or three decoders live, only one of them running.
 *
 * A run says how long it is when it starts (step-events.ts). One shorter than
 * the usual step (a held key's, a glide home) keeps the usual step's hold, so a
 * quick there-and-back still finds its element.
 */
export const HOLD_MARGIN_MS = 200;

export function holdFor(runMs: number) {
  return Math.max(runMs, DEFAULT_SETTINGS.duration) + HOLD_MARGIN_MS;
}

const KEEP_FORMER = 1;
const MOUNT_QUIET_MS = 260;

const keys = new WeakMap<HTMLElement, string>();
let nextKey = 0;

function keyFor(element: HTMLElement) {
  let key = keys.get(element);
  if (!key) {
    key = `fc${nextKey++}`;
    keys.set(element, key);
  }
  return key;
}

/** The visitor asked their browser to save data: fetch nothing ahead. */
function savesData() {
  const conn = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection;
  return !!conn?.saveData;
}

/**
 * Finds the empty boxes the shipped layout already draws, so the prototype can
 * fill them without editing home-cards.tsx or home-carousel.tsx. Blur copies
 * and seam ghosts are filled too, otherwise the peek would show a bare surface.
 */
function findTargets(root: HTMLElement): Target[] {
  const targets: Target[] = [];

  // The page mounts the carousel in both orientations and shows one (md).
  // Only the one on screen is filled: the other is not laid out, so a clip
  // mounted in it would decode for nothing.
  const showing: Orientation = window.matchMedia(mq.md).matches
    ? "horizontal"
    : "vertical";

  const slides = root.querySelectorAll<HTMLElement>(
    '[aria-roledescription="slide"]',
  );
  const total = [...slides].filter(
    (slide) =>
      slide.closest<HTMLElement>("[data-orientation]")?.dataset.orientation ===
        showing && !slide.hasAttribute("data-ghost"),
  ).length;
  for (const slide of slides) {
    const orientation =
      slide.closest<HTMLElement>("[data-orientation]")?.dataset.orientation;
    if (orientation && orientation !== showing) continue;
    const id = slide.dataset.item ?? "";
    for (const element of slide.querySelectorAll<HTMLElement>(".car-content")) {
      const copy = element.closest("[data-peek-blur]");
      const eligible = !copy && !slide.hasAttribute("data-side");
      targets.push({
        key: keyFor(element),
        element,
        id,
        kind: "slide",
        lead: slide.dataset.slot === "0" && !copy,
        ghost: "ghost" in slide.dataset,
        eligible,
        front: eligible && slide.dataset.slot === "0",
        peek: !copy && slide.hasAttribute("data-side"),
        near:
          !copy &&
          !slide.hasAttribute("data-ghost") &&
          Number(slide.dataset.slot) >= 1 &&
          Number(slide.dataset.slot) < AXIS[showing].slots,
        posterNear:
          slide.hasAttribute("data-ghost") ||
          posterNear(Number(slide.dataset.slot), total, AXIS[showing].slots),
        posterAhead: posterAhead(
          Number(slide.dataset.slot),
          total,
          AXIS[showing].slots,
        ),
      });
    }
  }

  for (const element of root.querySelectorAll<HTMLElement>(
    "a.ring-card:not(.car-host)",
  )) {
    targets.push({
      key: keyFor(element),
      element,
      id: element.dataset.workCard ?? "",
      kind: "stacked",
      lead: true,
      ghost: false,
      eligible: true,
      front: false,
      peek: false,
      near: false,
      posterNear: true,
      posterAhead: false,
    });
  }

  return targets;
}

function signature(targets: Target[]) {
  return targets
    .map(
      (t) =>
        `${t.key}:${t.id}:${t.lead}:${t.front}:${t.eligible}:${t.peek}:${t.near}:${t.posterNear}:${t.posterAhead}`,
    )
    .join("|");
}

export function FeatureCards({
  items,
  covers,
  playCard,
}: {
  items: CarouselItem[];
  /** By slug. */
  covers: Record<string, Cover>;
  playCard: ReactNode;
}) {
  const wide = useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(mq.md).matches,
    () => true,
  );
  const reduced = useReducedMotion();
  // Any drawer route (`/work`, `/work/<slug>`, `/about`, `/play`) covers the
  // cards, so their clips stop decoding: an unseen 1080p-class decode must not
  // compete with the open flight for frames.
  const covered = usePathname() !== "/";
  // The drawer's close flight has started (pf-3x9.71). The route only flips
  // home when that flight has landed, so waiting for it left the clips to
  // remount, reload and fade in after the card was already back on screen.
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    const onClosing = () => setClosing(true);
    const onOpened = () => setClosing(false);
    window.addEventListener(OVERLAY_CLOSING_EVENT, onClosing);
    window.addEventListener(OVERLAY_OPENED_EVENT, onOpened);
    return () => {
      window.removeEventListener(OVERLAY_CLOSING_EVENT, onClosing);
      window.removeEventListener(OVERLAY_OPENED_EVENT, onOpened);
    };
  }, []);
  // A drawer opening over the cards ends any earlier close.
  const [wasCovered, setWasCovered] = useState(covered);
  if (wasCovered !== covered) {
    setWasCovered(covered);
    if (covered) setClosing(false);
  }
  // The cards have been on screen at least once, so a covered clip is a mounted
  // one that can simply be paused. A page loaded straight into a drawer has none
  // to keep: nothing mounts under it, and the close flight starts them.
  const [seenHome, setSeenHome] = useState(!covered);
  if (!covered && !seenHome) setSeenHome(true);
  // Covered clips stay mounted and paused on their frame (no decode, no remount),
  // and play again from the first frame of the close flight.
  const suspended = covered && !closing;
  const live = !covered || closing || seenHome;
  const rootRef = useRef<HTMLDivElement>(null);
  const [targets, setTargets] = useState<Target[]>([]);
  const [ready, setReady] = useState(false);
  // Ids whose clips play now, and the ones that keep a paused element for a
  // moment (holdFor, above).
  const [active, setActive] = useState<ReadonlySet<string>>(() => new Set());
  const [kept, setKept] = useState<ReadonlySet<string>>(() => new Set());

  // A non-main card plays while the pointer is on it and stops on its frame when
  // the pointer leaves. `now` is the card under the pointer; `held` is the last
  // one hovered, kept mounted and paused so hovering it again resumes with no
  // remount (one extra decoder at most).
  const [hover, setHover] = useState<{
    now: string | null;
    held: string | null;
  }>({ now: null, held: null });
  const pointHover = (id: string | null) =>
    setHover((s) =>
      s.now === id ? s : { now: id, held: id ?? s.now ?? s.held },
    );
  // The hovered cards (the one playing, the last one hovered) when a drawer
  // started to cover the cards. Their <video> stays mounted, paused, under the
  // drawer instead of unmounting, so the open commit copies no frame: the
  // element itself is the held picture (pf-3x9.115.10). Emptied once the drawer
  // has landed (below) or the cards are uncovered.
  const [underDrawer, setUnderDrawer] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [drawerCovered, setDrawerCovered] = useState(covered);
  if (drawerCovered !== covered) {
    setDrawerCovered(covered);
    setUnderDrawer(
      covered
        ? new Set([hover.now, hover.held].filter((t): t is string => !!t))
        : new Set(),
    );
  }
  const pointHoverRef = useRef(pointHover);
  useEffect(() => {
    pointHoverRef.current = pointHover;
  });

  // Once a drawer has landed over the cards, every side card goes back to its
  // start (pf-3x9.101): the clip's saved time and held frame are dropped and the
  // hover memory cleared, so however the drawer closes, the card returns on its
  // poster (the clip's first frame) with nothing left to change. Cards in the
  // main slot (`active`) keep their place. Until the drawer has landed the
  // paused frame stays on show, so nothing pops while it grows (pf-3x9.100).
  const resetRef = useRef<() => void>(() => {});
  useEffect(() => {
    resetRef.current = () => {
      for (const [id, cover] of Object.entries(covers)) {
        if (!active.has(id) && "video" in cover && cover.video)
          resetClip(cover.video);
      }
      setHover({ now: null, held: null });
      setUnderDrawer(new Set());
    };
  });
  useEffect(() => {
    const landed = () => resetRef.current();
    window.addEventListener(OVERLAY_OPENED_EVENT, landed);
    return () => window.removeEventListener(OVERLAY_OPENED_EVENT, landed);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    // Hover needs a real hover pointer; touch has none.
    const over = (event: PointerEvent) => {
      if (!canHover() || !isHoverPointer(event)) return;
      const slide = (event.target as Element | null)?.closest<HTMLElement>(
        '[aria-roledescription="slide"]',
      );
      // The main card already plays; a seam ghost is not a card to hover. The
      // peek's copy is: it plays like any other side card.
      const ok =
        slide &&
        // The peek's slide is a ghost too (no link, no focus) but takes pointer.
        (!slide.hasAttribute("data-ghost") ||
          slide.hasAttribute("data-side")) &&
        slide.dataset.slot !== "0";
      pointHoverRef.current(ok ? (slide.dataset.item ?? null) : null);
    };
    const out = () => pointHoverRef.current(null);
    root.addEventListener("pointerover", over);
    root.addEventListener("pointerleave", out);
    return () => {
      root.removeEventListener("pointerover", over);
      root.removeEventListener("pointerleave", out);
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let current = "";
    let front = new Set<string>();
    let former: { id: string; until: number }[] = [];
    // The length of the last run the carousel started.
    let runMs = 0;
    // Ids with a <video> element now: the playing ones and the paused former.
    let mounted = new Set<string>();
    let playing = new Set<string>();
    let paused = new Set<string>();
    let changedAt = -Infinity;
    // The front changed again within MOUNT_QUIET_MS of its last change.
    let burst = false;
    let timer: number | undefined;
    let live = false;

    const evaluate = () => {
      window.clearTimeout(timer);
      const now = performance.now();
      former = former
        .filter((f) => !front.has(f.id) && now < f.until)
        .slice(0, KEEP_FORMER);
      const quiet = !burst || now - changedAt >= MOUNT_QUIET_MS;
      const next = new Set<string>();
      const hold = new Set<string>();
      // A new front mounts at once unless the front keeps changing (a held key).
      for (const id of front) if (quiet || mounted.has(id)) next.add(id);
      // A former front keeps its element, paused, until its hold is over.
      for (const f of former) if (mounted.has(f.id)) hold.add(f.id);

      let wake = Infinity;
      if (!quiet) wake = changedAt + MOUNT_QUIET_MS;
      for (const f of former) wake = Math.min(wake, f.until);
      if (Number.isFinite(wake)) {
        timer = window.setTimeout(evaluate, Math.max(wake - now, 0) + 5);
      }

      const same = (a: Set<string>, b: Set<string>) =>
        a.size === b.size && [...a].every((id) => b.has(id));
      if (!same(next, playing) || !same(hold, paused)) {
        playing = next;
        paused = hold;
        mounted = new Set([...next, ...hold]);
        // Synchronous: the pause has to land in the commit that follows the
        // step's slot change, before the first frame of the glide is painted.
        const apply = () => {
          setActive(next);
          setKept(hold);
        };
        // The first pass runs inside this effect, where React cannot flush.
        if (live) flushSync(apply);
        else apply();
      }
    };

    const sync = () => {
      const next = findTargets(root);
      const key = signature(next);
      if (key === current) return;
      current = key;
      // One commit: the faces mount and the server stand-ins unmount.
      setTargets(next);
      setReady(true);

      const now = next.filter((t) => t.kind === "slide" && t.front);
      const ids = new Set(now.map((t) => t.id));
      const changed =
        ids.size !== front.size || [...ids].some((id) => !front.has(id));
      if (changed) {
        const at = performance.now();
        // Most recent first; a card already waiting to expire keeps its place.
        const left = [...front]
          .filter((id) => !ids.has(id))
          .map((id) => ({ id, until: at + holdFor(runMs) }));
        former = [...left, ...former.filter((f) => !ids.has(f.id))];
        front = ids;
        burst = at - changedAt < MOUNT_QUIET_MS;
        changedAt = at;
      }
      evaluate();
    };
    sync();
    live = true;
    // Announced in the same task as the slot change, before the observer below
    // hears of it, so `sync` knows how long the run that moved the cards is.
    const onStepStart = (event: Event) => {
      runMs = stepRunMs(event);
    };
    window.addEventListener(CAROUSEL_STEP_START, onStepStart);
    // Crossing md swaps which orientation is on screen without touching the DOM.
    const breakpoint = window.matchMedia(mq.md);
    breakpoint.addEventListener("change", sync);
    const observer = new MutationObserver(sync);
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-slot", "data-ghost", "data-item"],
    });
    return () => {
      window.removeEventListener(CAROUSEL_STEP_START, onStepStart);
      observer.disconnect();
      breakpoint.removeEventListener("change", sync);
      window.clearTimeout(timer);
    };
  }, []);

  // The held frames (face.tsx `frames`) belong to this carousel.
  useEffect(() => clearFrames, []);

  // C's cards all share the now-playing card's inset and art radius, so read
  // both from it rather than keep a second copy.
  useEffect(() => {
    const root = rootRef.current;
    const card = root?.querySelector<HTMLElement>(".now-playing-card");
    const art = card?.querySelector<HTMLElement>(".now-playing-art");
    if (!root || !card || !art) return;
    const read = () => {
      root.style.setProperty(
        "--fc-feature-inset",
        getComputedStyle(card).paddingLeft,
      );
      root.style.setProperty(
        "--fc-feature-radius",
        getComputedStyle(art).borderTopLeftRadius,
      );
    };
    read();
    const onSize = guardHome(read);
    const observer = new ResizeObserver(() => onSize());
    observer.observe(card);
    return () => {
      onSize.dispose();
      observer.disconnect();
    };
  }, []);

  // Posters one step ahead (pf-3x9.146, posterAhead) wait for the front card's,
  // which is the first paint, so they never compete with it.
  const [fetchAhead, setFetchAhead] = useState(false);
  useEffect(() => {
    const root = rootRef.current;
    if (!root || fetchAhead || savesData()) return;
    const check = () => {
      const front = targets.find((t) => t.front);
      if (!front) return;
      const poster = front.element.querySelector("img");
      if (!poster || poster.complete) setFetchAhead(true);
    };
    // load and error do not bubble: listen on the way down.
    root.addEventListener("load", check, true);
    root.addEventListener("error", check, true);
    // Already in (cached, or before hydration): no event is coming.
    const frame = requestAnimationFrame(check);
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener("load", check, true);
      root.removeEventListener("error", check, true);
    };
  }, [targets, fetchAhead]);

  // The cards the user is likely to hover or click next (the visible side cards
  // and the peek) keep a mounted <video> paused on its first frame, so a hover
  // only calls play(): no new element to load, revalidate and decode, which was
  // a visible pause before the clip started. The clips are large, so nothing is
  // fetched until the pointer first moves over the carousel: a visitor who never
  // reaches for it costs no transfer. Only on a hover pointer and an unmetered
  // connection.
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !wide || savesData() || !canHover()) return;
    const over = (event: PointerEvent) => {
      if (!isHoverPointer(event)) return;
      if (!(event.target as Element | null)?.closest(".car-row")) return;
      setWarm(true);
    };
    root.addEventListener("pointerover", over);
    return () => root.removeEventListener("pointerover", over);
  }, [wide]);
  const warmOn = warm && wide && !reduced && !covered;

  // A hovered card that has a peek copy plays there, not in its offscreen twin.
  const peekIds = new Set(targets.filter((t) => t.peek).map((t) => t.id));
  const titles = new Map(
    items.flatMap((item) =>
      item.kind === "work" ? [[item.slug, item.title] as const] : [],
    ),
  );

  return (
    <FeatureCardsReady.Provider value={ready}>
      <div ref={rootRef} data-fc="c">
        {/* The same props home-screen.tsx passes; only the cards are filled. */}
        <WarmReader />
        <HomeLayout
          entrance="soft"
          shipped
          horizon={false}
          items={items}
          playCard={playCard}
        />

        {targets.map((target) => {
          const cover = covers[target.id];
          if (!cover) return null;
          // A slide is only a target in the orientation on screen (findTargets).
          const shown = target.kind === "slide" || !wide;
          const face = (
            <Face
              title={titles.get(target.id) ?? ""}
              cover={cover}
              playing={
                shown &&
                !reduced &&
                live &&
                (target.kind === "stacked"
                  ? target.lead
                  : (target.eligible || target.peek) &&
                    ((target.eligible &&
                      (active.has(target.id) || kept.has(target.id))) ||
                      (warmOn && (target.near || target.peek)) ||
                      ((!covered || underDrawer.has(target.id)) &&
                        (target.peek || !peekIds.has(target.id)) &&
                        (hover.now === target.id || hover.held === target.id))))
              }
              paused={
                suspended ||
                (target.kind === "slide" &&
                  !active.has(target.id) &&
                  hover.now !== target.id &&
                  (kept.has(target.id) ||
                    hover.held === target.id ||
                    (warmOn && (target.near || target.peek))))
              }
              main={target.lead}
              enter={target.ghost}
              hold={target.eligible || target.peek}
              near={target.posterNear || (fetchAhead && target.posterAhead)}
              ahead={fetchAhead && target.posterAhead}
            />
          );
          return createPortal(
            target.kind === "stacked" ? (
              <span className="fc-stacked">{face}</span>
            ) : (
              face
            ),
            target.element,
            target.key,
          );
        })}
      </div>
    </FeatureCardsReady.Provider>
  );
}
