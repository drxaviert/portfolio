import { notFound } from "next/navigation";
import type { CarouselItem } from "@/components/home/carousel/home-carousel";
import { EMPTY_WORK_LABEL } from "@/components/home/empty-work";
import { coverImageFor, getMedia } from "@/lib/media";
import { ArtCard } from "@/components/home/art-card/art-card";
import { ListeningSync } from "@/components/horizon/listening-sync";
import { SharedHorizon } from "@/components/horizon/shared-horizon";
import { ART_DATA_VERSION, getTodaysArt } from "@/lib/daily-art";
import { FEATURED_SLUG, listWork } from "@/lib/work";
import { Proto } from "./_variants/proto";
import type { Cover } from "./_variants/proto";

export const metadata = {
  title: "Prototype · feature cards",
  robots: { index: false, follow: false },
};

/**
 * Prototype-only covers for studies whose frontmatter `cover` is a drawn
 * scene. A `media:` cover in the frontmatter wins over this table.
 */
const STAND_INS: Record<string, string> = {
  "ai-agents-google": "google-ai-agents-remake-2k-slowmo-314e33edea",
  "cash-app-cash-flow": "cash-flow-6562f7a566",
  cellixir: "celixir-01-v01a-7b1743d192",
  "good-form-rebrand": "good-form-reel-3ab73b7312",
  "growth-factors-deciem": "11242024-ordinary-growthfactors-16x9-a41566383b",
  klaris: "klaris-main-3a8b6c894a",
  linksys: "linksys-web-58e4afe00a",
  "london-public-library": "lpl-main-ccdd1a1d24",
  lullavibes: "lullavibes-instrumental-lullabies-rendit-a5e3dd48fa",
  "niod-deciem": "niod-cail-a01-dt-front-1-0064-c282a2d915",
  personal: "spray-09-04-72c2d407b9",
  "shapes-in-motion": "shapes-in-motion-v02-06-cbfe7000dd",
  "tribeca-film-festival-deciem": "ord-sv-ripple-01h-hd-prob4-3554f8ab40",
  "urban-decay": "ud-lip-toy-hero-visual-2-alt-still-v07i-d222f7c08c",
  "xylo-audio": "xylo-branding-good-form-5866566eb9",
};

/** Studies with no original on disk get a flat frame, bright or dark. */
const PLACEHOLDERS: Record<string, "bright" | "dark"> = {
  eroxon: "bright",
  "human-contact": "dark",
  metaview: "bright",
};

function coverFor(slug: string, cover: string): Cover {
  const id = cover.startsWith("media:") ? cover.slice(6) : STAND_INS[slug];
  if (!id) return { placeholder: PLACEHOLDERS[slug] ?? "dark" };

  const media = getMedia(id);
  return {
    poster: coverImageFor(id).fallback,
    video: media.kind === "video" ? media.mp4.url : undefined,
  };
}

export default async function FeatureCardsPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  // The same order and closing placeholder as home-screen.tsx.
  const works = listWork().sort(
    (a, b) =>
      Number(b.slug === FEATURED_SLUG) - Number(a.slug === FEATURED_SLUG),
  );
  const items: CarouselItem[] = [
    ...works.map((work) => ({
      kind: "work" as const,
      slug: work.slug,
      title: work.title,
    })),
    { kind: "placeholder" as const, title: EMPTY_WORK_LABEL },
  ];
  const covers: Record<string, Cover> = {
    ...Object.fromEntries(
      works.map((work) => [work.title, coverFor(work.slug, work.cover)]),
    ),
    // The closing card is the left peek of the first slot; it shows a flat
    // frame and its label rather than a bare surface.
    [EMPTY_WORK_LABEL]: { placeholder: "dark" },
  };

  const art = await getTodaysArt(ART_DATA_VERSION);

  // The shell app/(site)/layout.tsx puts around the homepage, minus its dev
  // tuning panel, which would cover the composition under review.
  return (
    <>
      <SharedHorizon />
      <ListeningSync />
      <Proto items={items} covers={covers} playCard={<ArtCard art={art} />} />
    </>
  );
}
