import type { ReactNode } from "react";
import type { CarouselItem } from "@/components/home/carousel/home-carousel";
import { FeatureCards } from "@/components/home/feature-cards/feature-cards";
import type { Cover } from "@/components/home/feature-cards/face";
import { coverImageFor, getMedia } from "@/lib/media";
import { FEATURED_SLUG, listWork } from "@/lib/work";
import "@/components/home/home-entrance.css";

/**
 * A study's card cover from its frontmatter: a `media:<id>` cover is its
 * poster plus, for a video, the mp4; anything else is a flat dark frame.
 */
function coverFor(cover: string): Cover {
  if (!cover.startsWith("media:")) return { placeholder: "dark" };

  const id = cover.slice("media:".length);
  const media = getMedia(id);

  return {
    poster: coverImageFor(id).fallback,
    video: media.kind === "video" ? media.mp4.url : undefined,
  };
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
  const works = listWork().sort(
    (a, b) =>
      Number(b.slug === FEATURED_SLUG) - Number(a.slug === FEATURED_SLUG),
  );
  const covers: Record<string, Cover> = Object.fromEntries(
    works.map((work) => [work.title, coverFor(work.cover)]),
  );
  const items: CarouselItem[] = works.map((work) => {
    const cover = covers[work.title];
    return {
      kind: "work" as const,
      slug: work.slug,
      title: work.title,
      poster: "poster" in cover ? cover.poster : undefined,
    };
  });

  return <FeatureCards items={items} covers={covers} playCard={playCard} />;
}
