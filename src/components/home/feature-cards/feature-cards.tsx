"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import type { CarouselItem } from "@/components/home/carousel/home-carousel";
import { HomeLayout } from "@/components/home/home-layout";
import { useReducedMotion } from "@/components/home/use-reduced-motion";
import { WarmReader } from "@/components/work/warm-reader";
import "@/components/home/home-entrance.css";
import { Face, FeatureCardsReady } from "./face";
import type { Cover } from "./face";
import "./feature-cards.css";

function subscribeWide(onChange: () => void) {
  const query = window.matchMedia("(min-width: 768px)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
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

export function FeatureCards({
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
  const reduced = useReducedMotion();
  // Any drawer route (`/work`, `/work/<slug>`, `/about`, `/play`) covers the
  // cards, so their clips stop decoding: an unseen 1080p-class decode must not
  // compete with the open flight for frames.
  const covered = usePathname() !== "/";
  const rootRef = useRef<HTMLDivElement>(null);
  const [targets, setTargets] = useState<Target[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let current = "";
    const sync = () => {
      const next = findTargets(root);
      const key = signature(next);
      if (key === current) return;
      current = key;
      // One commit: the faces mount and the server stand-ins unmount.
      setTargets(next);
      setReady(true);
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
          const cover = covers[target.title];
          if (!cover) return null;
          const shown = wide === (target.kind === "slide");
          const face = (
            <Face
              title={target.title}
              cover={cover}
              playing={target.lead && shown && !reduced && !covered}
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
    </FeatureCardsReady.Provider>
  );
}
