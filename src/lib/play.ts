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
};

export const PLAY: readonly PlayMeta[] = [
  {
    slug: "daily-painting",
    title: "Daily painting",
    subtitle: "Personal",
    year: "2026",
    role: "Web Toy",
    summary:
      "A homepage web toy serving a fresh painting from The Metropolitan Museum of Art each day.",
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
