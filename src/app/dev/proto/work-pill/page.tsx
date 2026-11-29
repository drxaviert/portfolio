import { notFound } from "next/navigation";
import { PINNED_SLUG } from "@/components/work/work-filter";
import { FEATURED_SLUG, listWork } from "@/lib/work";
import { WorkPillProto } from "./work-pill-proto";

/**
 * Throwaway prototype: the /work index's Motion/3D pill with a clear cue.
 *
 * The top half is the real index in a frame, so the pill can be toggled on the
 * shipped rows; the sheet below compares the state at 2x and four X treatments.
 * Dev-only; deep links 404 in a production build.
 */
export const metadata = {
  title: "Prototype · work filter pill",
  robots: { index: false, follow: false },
};

/** Motion & Stills leads, then the featured study, as on /work. */
function rank(slug: string): number {
  if (slug === PINNED_SLUG) return 0;
  if (slug === FEATURED_SLUG) return 1;
  return 2;
}

export default function WorkPillPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const works = listWork().sort((a, b) => rank(a.slug) - rank(b.slug));

  return <WorkPillProto works={works} />;
}
