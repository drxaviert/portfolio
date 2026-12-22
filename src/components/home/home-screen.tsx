import type { ReactNode } from "react";
import type { CarouselItem } from "@/components/home/carousel/home-carousel";
import { FeatureCards } from "@/components/home/feature-cards/feature-cards";
import type { Cover } from "@/components/home/feature-cards/face";
import { FEATURED_SLUG, listWork, workCardMedia } from "@/lib/work";
import type { WorkMeta } from "@/lib/work";
import "@/components/home/home-entrance.css";

/** Studies that stay in the /work drawer but are not homepage cards. */
const CAROUSEL_HIDDEN: ReadonlySet<string> = new Set([
  "work-playground",
  "personal",
]);

/**
 * A study's card cover, from the same rule the /work drawer uses
 * (`workCardMedia`) at card size: the full encode, not the drawer row's 480p
 * clip. A drawn-scene cover is a flat dark frame.
 */
function coverFor(work: WorkMeta): Cover {
  return workCardMedia(work, "card") ?? { placeholder: "dark" };
}

/**
 * The homepage, server-rendered. `/` renders it as the page; a direct load of a
 * study renders it underneath the reader, so closing that reader has a card to
 * fly into exactly as it does after a soft navigation.
 *
 * This component stays synchronous and data-free. The route entry (`/` or the
 * `/work` layout) awaits the daily painting and passes the filled card through
 * `playCard`; HomeLayout is also imported by a client dev harness, so no fetch
 * or async component may live below it.
 *
 * It runs the shipped Soft focus entrance (split blur): the cards rise and
 * sharpen while the veil clears, starting from the server-rendered markup with
 * no JS in the way. `shipped` adds the veil layer and the one-play-per-document
 * gate — a hard load of `/` plays, a client-side arrival does not, and the
 * reader marks the document before it closes so the copy behind it is resting.
 */
export function HomeScreen({ playCard }: { playCard: ReactNode }) {
  // The featured study leads; the rest keep reading order. The carousel wraps,
  // so the first card's left peek is the last study; there is no closing card.
  const works = listWork()
    .filter((work) => !CAROUSEL_HIDDEN.has(work.slug))
    .sort(
      (a, b) =>
        Number(b.slug === FEATURED_SLUG) - Number(a.slug === FEATURED_SLUG),
    );
  const covers: Record<string, Cover> = Object.fromEntries(
    works.map((work) => [work.title, coverFor(work)]),
  );
  const items: CarouselItem[] = works.map((work) => {
    const cover = covers[work.title];
    return {
      kind: "work" as const,
      slug: work.slug,
      title: work.title,
      poster: "poster" in cover ? cover.poster : undefined,
      focal: "poster" in cover ? cover.focal : undefined,
    };
  });

  return <FeatureCards items={items} covers={covers} playCard={playCard} />;
}
