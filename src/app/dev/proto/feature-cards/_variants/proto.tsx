"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { PhasePicker } from "@/app/dev/prototype/phase-picker";
import { ViewportEdgeBlur } from "@/components/edge-blur/viewport-edge-blur";
import type { CarouselItem } from "@/components/home/carousel/home-carousel";
import { HomeLayout } from "@/components/home/home-layout";
import { useReducedMotion } from "@/components/home/use-reduced-motion";
import { NavDock } from "@/components/nav/nav-dock";
import { WarmReader } from "@/components/work/warm-reader";
import "@/components/home/home-entrance.css";
import "./feature-cards.css";

export type Cover =
  | { placeholder: "bright" | "dark" }
  | { poster: string; video?: string; placeholder?: undefined };

function subscribeWide(onChange: () => void) {
  const query = window.matchMedia("(min-width: 768px)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

type Small = "inset" | "bleed";

const SMALL_EVENT = "fc-small";

function subscribeSmall(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(SMALL_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(SMALL_EVENT, onChange);
  };
}

/** ?small=bleed, read client-side so direct links work (cacheComponents). */
function readSmall(): Small {
  return new URLSearchParams(window.location.search).get("small") === "bleed"
    ? "bleed"
    : "inset";
}

function chooseSmall(next: Small) {
  const url = new URL(window.location.href);
  url.searchParams.set("small", next);
  window.history.replaceState(window.history.state, "", url);
  window.dispatchEvent(new Event(SMALL_EVENT));
}

type Target = {
  key: string;
  element: HTMLElement;
  title: string;
  /** A carousel card, or the stacked featured card below md. */
  kind: "slide" | "stacked";
  /** The card whose video may play: the first slot, never a blur copy. */
  lead: boolean;
};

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

/**
 * Finds the empty boxes the shipped layout already draws, so the prototype can
 * fill them without editing home-cards.tsx or home-carousel.tsx. Blur copies
 * and seam ghosts are filled too, otherwise the peek would show a bare surface.
 */
function findTargets(root: HTMLElement): Target[] {
  const targets: Target[] = [];

  for (const slide of root.querySelectorAll<HTMLElement>(
    '[aria-roledescription="slide"]',
  )) {
    const label = slide.getAttribute("aria-label") ?? "";
    const title = label.slice(label.indexOf(": ") + 2);
    for (const element of slide.querySelectorAll<HTMLElement>(".car-content")) {
      targets.push({
        key: keyFor(element),
        element,
        title,
        kind: "slide",
        lead:
          slide.dataset.slot === "0" &&
          !("ghost" in slide.dataset) &&
          !element.closest("[data-peek-blur], [data-cross-blur]"),
      });
    }
  }

  for (const element of root.querySelectorAll<HTMLElement>(
    "a.ring-card:not(.car-host)",
  )) {
    targets.push({
      key: keyFor(element),
      element,
      title: element.getAttribute("aria-label") ?? "",
      kind: "stacked",
      lead: true,
    });
  }

  return targets;
}

function signature(targets: Target[]) {
  return targets.map((t) => `${t.key}:${t.title}:${t.lead}`).join("|");
}

function Video({ src, poster }: { src: string; poster: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    // React does not reflect `muted` to the attribute; set it before play().
    const video = ref.current;
    if (!video) return;
    video.muted = true;
    video.play().catch(() => {});
  }, [src]);

  return (
    <video
      ref={ref}
      className="fc-media"
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="metadata"
    />
  );
}

function Face({
  title,
  cover,
  playing,
  main,
}: {
  title: string;
  cover: Cover;
  playing: boolean;
  main: boolean;
}) {
  // A line never starts with the pipe: it stays with the word before it.
  const label = title.replaceAll(" |", " |");

  return (
    <span className="fc-face" aria-hidden="true" data-main={main || undefined}>
      <span className="fc-frame" data-placeholder={cover.placeholder}>
        {cover.placeholder === undefined ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="fc-media" src={cover.poster} alt="" />
            {playing && cover.video ? (
              <Video src={cover.video} poster={cover.poster} />
            ) : null}
          </>
        ) : null}
      </span>
      <span className="fc-title">
        <span>{label}</span>
      </span>
    </span>
  );
}

export function Proto({
  items,
  covers,
  playCard,
}: {
  items: CarouselItem[];
  covers: Record<string, Cover>;
  playCard: ReactNode;
}) {
  const wide = useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia("(min-width: 768px)").matches,
    () => true,
  );
  const small = useSyncExternalStore<Small>(
    subscribeSmall,
    readSmall,
    () => "inset",
  );
  const reduced = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const [targets, setTargets] = useState<Target[]>([]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let current = "";
    const sync = () => {
      const next = findTargets(root);
      const key = signature(next);
      if (key === current) return;
      current = key;
      setTargets(next);
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-slot", "data-ghost", "aria-label"],
    });
    return () => observer.disconnect();
  }, []);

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
    const observer = new ResizeObserver(read);
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={rootRef} data-fc="c" data-small={small}>
      {/* The same props home-screen.tsx passes; only the cards are filled. */}
      <WarmReader />
      <HomeLayout
        entrance="soft"
        shipped
        horizon={false}
        items={items}
        playCard={playCard}
      />
      <ViewportEdgeBlur />
      <NavDock showOnDev />
      <PhasePicker />
      <div className="fc-switch" role="group" aria-label="Small cards">
        {(["inset", "bleed"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={small === mode}
            onClick={() => chooseSmall(mode)}
          >
            {mode === "inset" ? "Inset" : "Bleed"}
          </button>
        ))}
      </div>

      {targets.map((target) => {
        const cover = covers[target.title];
        if (!cover) return null;
        const shown = wide === (target.kind === "slide");
        const face = (
          <Face
            title={target.title}
            cover={cover}
            playing={target.lead && shown && !reduced}
            main={target.lead}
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
  );
}
