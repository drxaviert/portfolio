import type { CSSProperties } from "react";
import { ArtCard } from "@/components/home/art-card/art-card";
import { artRatio } from "@/components/home/art-card/painting-frame";
import { ART_DATA_VERSION, getTodaysArt } from "@/lib/daily-art";
import "./daily-painting-embed.css";

/**
 * The case-study embed: the real ArtCard on today's painting, in a stage that
 * gives it the height the home's card row would. On a phone the stage hugs the
 * painting instead, so it needs the painting's ratio.
 */
export async function DailyPaintingEmbed() {
  const art = await getTodaysArt(ART_DATA_VERSION);

  return (
    <figure className="wd-fig wd-fig-wide dp-embed">
      <div
        className="dp-embed-stage art-card-fit"
        style={{ "--art-ratio": artRatio(art) } as CSSProperties}
      >
        <ArtCard art={art} />
      </div>
    </figure>
  );
}
