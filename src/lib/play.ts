import type { MDXProps } from "mdx/types";
import type { ComponentType } from "react";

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
  /** OKLCH hue (0-360) of the row's hover trail on /play. */
  hue: number;
};

export const PLAY: readonly PlayMeta[] = [
  {
    slug: "daily-painting",
    title: "Daily painting",
    subtitle:
      "One public-domain painting a day, in a frame that follows the sky",
    year: "2026",
    role: "Interactive",
    summary:
      "The card on the home page: today's painting from the Art Institute of Chicago, a frame that changes with the time of day, and a shredder.",
    hue: 85,
  },
];

export const PLAY_BODIES: Record<
  string,
  () => Promise<{ default: ComponentType<MDXProps> }>
> = {
  "daily-painting": () => import("../../content/play/daily-painting.mdx"),
};

export function listPlay(): readonly PlayMeta[] {
  return PLAY;
}

export function getPlay(slug: string): PlayMeta | null {
  return PLAY.find((entry) => entry.slug === slug) ?? null;
}
