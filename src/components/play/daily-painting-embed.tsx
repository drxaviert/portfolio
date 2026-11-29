import { ArtCard } from "@/components/home/art-card/art-card";
import { ART_DATA_VERSION, getTodaysArt } from "@/lib/daily-art";
import "./daily-painting-embed.css";

/**
 * The case-study embed: the real ArtCard on today's painting, in a stage that
 * gives it the height the home's card row would.
 */
export async function DailyPaintingEmbed() {
  const art = await getTodaysArt(ART_DATA_VERSION);

  return (
    <figure className="wd-fig wd-fig-wide dp-embed">
      <div className="dp-embed-stage">
        <ArtCard art={art} />
      </div>
      <figcaption className="wd-caption">
        Live: today&apos;s painting. Click the painting to shred it, the rest
        of the card for the full view.
      </figcaption>
    </figure>
  );
}
