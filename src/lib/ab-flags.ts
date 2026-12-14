/**
 * Dev-only A/B flags for the /about streak bug (pf-3x9.123). REMOVE with
 * src/components/dev/ab-flags.tsx once the cause is found.
 *
 * `?ab=nofit,noblur` (comma or `+` separated) turns off one suspect each.
 * Always empty in production.
 */
export const AB_FLAGS = [
  "nofit",
  "webp",
  "jpg",
  "noblur",
  "nofilter",
  "nolenis",
  "decodesync",
  "contain",
] as const;

export type AbFlag = (typeof AB_FLAGS)[number];

export function abFlags(search?: string): AbFlag[] {
  if (process.env.NODE_ENV === "production") return [];
  if (typeof window === "undefined" && search === undefined) return [];

  const raw =
    new URLSearchParams(search ?? window.location.search).get("ab") ?? "";

  return raw
    .split(/[,+\s]+/)
    .filter((flag): flag is AbFlag =>
      (AB_FLAGS as readonly string[]).includes(flag),
    );
}

export function abHas(flag: AbFlag): boolean {
  return abFlags().includes(flag);
}
