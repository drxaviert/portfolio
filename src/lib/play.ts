import type { MDXProps } from "mdx/types";
import type { ComponentType } from "react";
import type { Still } from "./thumb-phase";

/**
 * The Play drawer's studies: small interactive pieces, each opening at
 * `/play/<slug>`. The body is an MDX file in `content/play`, loaded on the
 * server like a work study's.
 */
export type PlayMeta = {
  slug: string;
  title: string;
  subtitle: string;
  year: string;
  role: string;
  summary: string;
  /** What the index row shows on a phone: a still, or the site's own orb. */
  thumb?: Still | "orb";
};

export const PLAY: readonly PlayMeta[] = [
  {
    slug: "daily-art",
    title: "Daily Art",
    subtitle: "Personal",
    year: "2026",
    role: "Web Toy",
    summary:
      "A homepage web toy serving a fresh painting from The Metropolitan Museum of Art each day.",
    // One painting from the pool, not today's: a live one would add a
    // museum request to every visit of the index.
    thumb: {
      url: "/thumbs/play-daily-art.webp",
      width: 240,
      height: 388,
      focal: { x: 50, y: 12 },
      // Too small to fill a tile, and a painting is not a thing to crop.
      whole: true,
    },
  },
  {
    slug: "stressball-orb",
    title: "Stressball Orb",
    subtitle: "Personal",
    year: "2026",
    role: "Web Toy",
    summary:
      "A web toy in the nav bar, for when your hands are itching to do something.",
    thumb: "orb",
  },
];

export const PLAY_BODIES: Record<
  string,
  () => Promise<{ default: ComponentType<MDXProps> }>
> = {
  "daily-art": () => import("../../content/play/daily-art.mdx"),
  "stressball-orb": () => import("../../content/play/stressball-orb.mdx"),
};

export function listPlay(): readonly PlayMeta[] {
  return PLAY;
}

export function getPlay(slug: string): PlayMeta | null {
  return PLAY.find((entry) => entry.slug === slug) ?? null;
}
