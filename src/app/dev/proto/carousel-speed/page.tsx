import { notFound } from "next/navigation";
import { ArtCard } from "@/components/home/art-card/art-card";
import { HomeScreen } from "@/components/home/home-screen";
import { ListeningSync } from "@/components/horizon/listening-sync";
import { SharedHorizon } from "@/components/horizon/shared-horizon";
import { ViewportEdgeBlur } from "@/components/edge-blur/viewport-edge-blur";
import { ART_DATA_VERSION, getTodaysArt } from "@/lib/daily-art";
import { EnableSpeed } from "./enable-speed";

/**
 * Debug prototype (pf-3x9.68): the shipped home carousel, mounted as `/` mounts
 * it, with the motion-debug overlay switched on (it is on every dev route now).
 * Dev-only; deep links 404 in a production build. Not in the nav or sitemap.
 */
export const metadata = {
  title: "Prototype · carousel speed",
  robots: { index: false, follow: false },
};

export default async function CarouselSpeedPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const art = await getTodaysArt(ART_DATA_VERSION);

  return (
    <>
      <EnableSpeed />
      <SharedHorizon />
      <ListeningSync />
      <HomeScreen playCard={<ArtCard art={art} />} />
      <ViewportEdgeBlur />
    </>
  );
}
