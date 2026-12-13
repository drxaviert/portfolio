import type { ReactNode } from "react";
import { ArtCard } from "@/components/home/art-card/art-card";
import { RiseLabels } from "@/components/work/rise-labels";
import { ViewportEdgeBlur } from "@/components/edge-blur/viewport-edge-blur";
import { HomeScreen } from "@/components/home/home-screen";
import { ListeningSync } from "@/components/horizon/listening-sync";
import { ListeningTunerDev } from "@/components/horizon/listening-tuner-dev";
import { SharedHorizon } from "@/components/horizon/shared-horizon";
import { ART_DATA_VERSION, getTodaysArt } from "@/lib/daily-art";

/**
 * The shipped site shell.
 *
 * `(site)` wraps `/` and `/work*` only, so the one horizon instance can sit
 * above both routes and survive a navigation between them: one canvas, one
 * WebGL context and one CSS-to-WebGL handoff per document. Dev prototypes,
 * messages and the live scene stay outside the group and keep their own
 * backgrounds.
 *
 * The horizon lives here, not in the root layout, so the route gate is the
 * route tree itself rather than a client `usePathname()` read. That read made
 * the horizon a postponed client hole in the prerender: a cached shell could
 * be served without it, the client then rendered it, and React reported a
 * hydration mismatch (#418). The horizon stays static in every shell.
 *
 * The homepage is mounted here too, once, so it is the same instance on `/`
 * and under the `/work*` drawer: the daily painting's shred, the carousel and
 * the player keep running through every open and close instead of remounting
 * with a route's own copy. This server entry owns the daily painting fetch and
 * passes the filled card to the sync HomeScreen, so the client-reachable
 * HomeLayout never fetches or calls a Server Action during initial render.
 *
 * The viewport edge blur is mounted here too, beside the homepage it softens,
 * so it lives through every open and close of the drawer. Mounted by `/` alone
 * it snapped on after a close landed (the route flips after the flight) and
 * vanished at the route flip of an open, a pop either way. Under the drawer it
 * is covered by the panel and the scrim (z-index 40 against 50).
 */
export default async function SiteLayout({
  children,
}: {
  children: ReactNode;
}) {
  const art = await getTodaysArt(ART_DATA_VERSION);

  return (
    <>
      <SharedHorizon />
      <ListeningSync />
      <ListeningTunerDev />
      <HomeScreen playCard={<ArtCard art={art} />} />
      <ViewportEdgeBlur />
      <RiseLabels />
      {children}
    </>
  );
}
