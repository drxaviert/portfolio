import { notFound } from "next/navigation";
import { ArtCard } from "@/components/home/art-card/art-card";
import { ArtImage } from "@/components/home/art-card/art-image";
import { PaintingFrame } from "@/components/home/art-card/painting-frame";
import { ART_DATA_VERSION, fallbackArt, getTodaysArt } from "@/lib/daily-art";
import type { DailyArt } from "@/lib/daily-art";
import "./lab.css";

/**
 * Dev lab for the daily painting card.
 *
 * Every sample is pinned to a real Met object id (except the bundled fallback) and
 * rendered at the three sizes the home actually gives the card:
 *
 *   1440 → 849 × 276
 *   1024 → 728 × 220
 *    375 → 171 × 160
 *
 * That covers portrait, landscape, square, panorama and tall-scroll aspects.
 * The frame material follows the phase, not the artwork: ornate gilt on the
 * light surface and the same ornate gilt with the walnut palette at night.
 * The top row shows the live day and night materials side by side; the matrix
 * shows them on several paintings, and the samples below keep the real cards.
 */
export const metadata = {
  title: "Daily painting card lab",
  robots: { index: false, follow: false },
};

type LabSample = {
  key: string;
  caption: string;
  note?: string;
  art: DailyArt;
};

const CARD_SIZES = [
  { label: "1440 · 849 × 276", width: 849, height: 276 },
  { label: "1024 · 728 × 220", width: 728, height: 220 },
  { label: "375 · 171 × 160", width: 171, height: 160 },
] as const;

/**
 * Contrast matrix instrumentation: several paintings on the real card surface
 * in every phase. Nested data-phase blocks re-declare the phase tokens for
 * their subtree, so one page can show all four side by side. The material is
 * phase-driven, not era-driven; the samples below keep the real cards.
 */
const PHASE_COLUMNS = [
  { id: "day", label: "Day" },
  { id: "dawn", label: "Dawn" },
  { id: "dusk", label: "Dusk" },
  { id: "night", label: "Night" },
] as const;

const SAMPLE_ROWS = [
  {
    sampleKey: "portrait-ornate",
    label: "Portrait",
    note: "0.77 · Madame Cézanne in a Red Dress",
  },
  {
    sampleKey: "landscape-carved",
    label: "Landscape",
    note: "2.07 · The Horse Fair",
  },
  {
    sampleKey: "square-walnut",
    label: "Square",
    note: "0.95 · Aristotle with a Bust of Homer",
  },
  {
    sampleKey: "scroll",
    label: "Tall scroll",
    note: "0.27 · Wild geese descending to sandbar",
  },
  {
    sampleKey: "fallback",
    label: "Bundled stand-in",
    note: "4:3 · no image",
  },
] as const;

type MetSample = Pick<
  DailyArt,
  | "id"
  | "title"
  | "artist"
  | "dateDisplay"
  | "dateStart"
  | "placeOfOrigin"
  | "styleTitle"
  | "medium"
  | "synopsis"
  | "imageId"
> & {
  /** Width / height; the Met API gives centimetres, only the ratio matters. */
  aspect: number;
};

function metArt(sample: MetSample, date: string): DailyArt {
  const { aspect, ...fields } = sample;

  return {
    ...fields,
    synopsisCredit: null,
    date,
    width: Math.round(aspect * 1000),
    height: 1000,
    lqip: null,
    sourceUrl: `https://www.metmuseum.org/art/collection/search/${sample.id}`,
    alt: `${sample.title} by ${sample.artist}, ${sample.dateDisplay}`,
    fallback: false,
  };
}

const MET_SAMPLES: Record<string, { caption: string; sample: MetSample }> = {
  "portrait-ornate": {
    caption: "Portrait · 0.77 · Madame Cézanne in a Red Dress, 1888-90",
    sample: {
      id: 435876,
      title: "Madame Cézanne (Hortense Fiquet, 1850–1922) in a Red Dress",
      artist: "Paul Cézanne",
      dateDisplay: "1888–90",
      dateStart: 1888,
      placeOfOrigin: null,
      styleTitle: null,
      medium: "Oil on canvas",
      synopsis: "Oil on canvas. The Met Museum, Open Access.",
      imageId: "ep~DP320128.jpg",
      aspect: 0.77,
    },
  },
  "landscape-carved": {
    caption: "Landscape · 2.07 · The Horse Fair, 1852-55",
    sample: {
      id: 435702,
      title: "The Horse Fair",
      artist: "Rosa Bonheur",
      dateDisplay: "1852–55",
      dateStart: 1852,
      placeOfOrigin: null,
      styleTitle: null,
      medium: "Oil on canvas",
      synopsis: "Oil on canvas. The Met Museum, Open Access.",
      imageId: "ep~DP-23550-001.jpg",
      aspect: 2.07,
    },
  },
  "square-walnut": {
    caption: "Near square · 0.95 · Aristotle with a Bust of Homer, 1653",
    sample: {
      id: 437394,
      title: "Aristotle with a Bust of Homer",
      artist: "Rembrandt (Rembrandt van Rijn)",
      dateDisplay: "1653",
      dateStart: 1653,
      placeOfOrigin: null,
      styleTitle: null,
      medium: "Oil on canvas",
      synopsis: "Oil on canvas. The Met Museum, Open Access.",
      imageId: "ep~DP-30758-001.jpg",
      aspect: 0.95,
    },
  },
  "landscape-walnut": {
    caption: "Landscape · 1.82 · Heart of the Andes, 1859",
    sample: {
      id: 10481,
      title: "Heart of the Andes",
      artist: "Frederic Edwin Church",
      dateDisplay: "1859",
      dateStart: 1859,
      placeOfOrigin: "American",
      styleTitle: null,
      medium: "Oil on canvas",
      synopsis: "Oil on canvas. The Met Museum, Open Access.",
      imageId: "ad~DT78.jpg",
      aspect: 1.82,
    },
  },
  panorama: {
    caption: "Panorama · 2.40 · A Hunting Scene, c. 1494-1500",
    sample: {
      id: 437283,
      title: "A Hunting Scene",
      artist: "Piero di Cosimo",
      dateDisplay: "ca. 1494–1500",
      dateStart: 1494,
      placeOfOrigin: null,
      styleTitle: null,
      medium: "Tempera on wood",
      synopsis: "Tempera on wood. The Met Museum, Open Access.",
      imageId: "ep~DP-19296-001.jpg",
      aspect: 2.4,
    },
  },
  scroll: {
    caption: "Tall scroll · 0.27 · Wild geese descending to sandbar",
    sample: {
      id: 39888,
      title: "Wild geese descending to sandbar",
      artist: "Unidentified artist",
      dateDisplay: "late 15th–early 16th century",
      dateStart: 1475,
      placeOfOrigin: "Korea",
      styleTitle: "Joseon dynasty (1392–1910)",
      medium: "Hanging scroll; ink on silk",
      synopsis: "Hanging scroll; ink on silk. The Met Museum, Open Access.",
      imageId: "as~DT6930.jpg",
      aspect: 0.27,
    },
  },
  "portrait-walnut": {
    caption: "Tall portrait · 0.52 · The Dream of the Shepherd, 1896",
    sample: {
      id: 634108,
      title: "The Dream of the Shepherd (Der Traum des Hirten)",
      artist: "Ferdinand Hodler",
      dateDisplay: "1896",
      dateStart: 1896,
      placeOfOrigin: null,
      styleTitle: null,
      medium: "Oil on canvas",
      synopsis: "Oil on canvas. The Met Museum, Open Access.",
      imageId: "ep~DP318843.jpg",
      aspect: 0.52,
    },
  },
};

function samples(today: string): LabSample[] {
  return [
    ...Object.entries(MET_SAMPLES).map(([key, { caption, sample }]) => ({
      key,
      caption,
      art: metArt(sample, today),
    })),
    {
      key: "fallback",
      caption: "Bundled stand-in · API unavailable · 4:3",
      note: "No Met request or image: this is the card's fallback painting.",
      art: fallbackArt(today),
    },
  ];
}

export default async function ArtCardLabPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const today = (await getTodaysArt(ART_DATA_VERSION)).date;
  const items = samples(today);
  const artByKey = new Map(items.map((item) => [item.key, item.art]));
  const nightGiltArt = artByKey.get("portrait-ornate");

  return (
    <main className="art-lab">
      <header className="art-lab-header">
        <p className="art-lab-kicker">Dev lab · not shipped</p>
        <h1 className="art-lab-title">Daily painting card</h1>
        <p className="art-lab-lede">
          Every pinned artwork at the three sizes the home gives the card. The
          text block sits left, the frame right; the frame takes its aspect from
          the source painting and the text column clamps first at 160px.
        </p>
        <p className="art-lab-note">
          Artwork metadata is fixed by Met object id; image bytes still come
          from the Met&apos;s open-access image CDN through the local proxy. The
          frame material follows the phase: ornate gilt on the light surface,
          the same ornate gilt with the walnut palette at night.
        </p>
      </header>

      {nightGiltArt ? (
        <section
          className="art-lab-section"
          aria-labelledby="night-frame-title"
        >
          <div className="art-lab-caption">
            <h2 className="art-lab-sample-title" id="night-frame-title">
              Night frame material
            </h2>
            <p className="art-lab-caption-line">
              One ornate gilt structure in both phases: the day frame on its
              light card surface, then the same frame at night with the walnut
              palette applied. Edge, bevels, grain layers, lip and mount
              structure are unchanged; only the colours differ.
            </p>
            <p className="art-lab-caption-note">
              This is the live night material — no variants.
            </p>
          </div>

          <div className="art-lab-matrix-scroll">
            <div className="art-lab-frame-compare">
              <figure className="art-lab-frame-figure">
                <div
                  className="art-lab-frame-stage art-lab-frame-stage-lg"
                  data-phase="day"
                >
                  <PaintingFrame art={nightGiltArt}>
                    <ArtImage art={nightGiltArt} />
                  </PaintingFrame>
                </div>
                <figcaption>
                  <p className="art-lab-frame-label">Day · ornate gilt</p>
                  <p className="art-lab-frame-note">
                    The light-surface reference.
                  </p>
                </figcaption>
              </figure>

              <figure className="art-lab-frame-figure">
                <div
                  className="art-lab-frame-stage art-lab-frame-stage-lg"
                  data-phase="night"
                >
                  <PaintingFrame art={nightGiltArt}>
                    <ArtImage art={nightGiltArt} />
                  </PaintingFrame>
                </div>
                <figcaption>
                  <p className="art-lab-frame-label">
                    Night · walnut palette on gilt
                  </p>
                  <p className="art-lab-frame-note">
                    The same structure with the walnut colours; live now.
                  </p>
                </figcaption>
              </figure>
            </div>
          </div>
        </section>
      ) : null}

      <section className="art-lab-section" aria-labelledby="frame-matrix-title">
        <div className="art-lab-caption">
          <h2 className="art-lab-sample-title" id="frame-matrix-title">
            Frame material by phase
          </h2>
          <p className="art-lab-caption-line">
            The same material for every painting: ornate gilt on the light
            surface and the walnut palette on that same gilt at night. Each
            frame sits in its own data-phase scope, so this is the matrix the
            face contrast is measured from (WCAG 1.4.11, target ≥ 3:1).
          </p>
        </div>

        <div className="art-lab-matrix-scroll">
          <div className="art-lab-matrix">
            <div className="art-lab-matrix-head">
              <span className="art-lab-matrix-corner">Painting</span>
              {PHASE_COLUMNS.map((phase) => (
                <span className="art-lab-matrix-phase" key={phase.id}>
                  {phase.label}
                </span>
              ))}
            </div>

            {SAMPLE_ROWS.map((row) => {
              const art = artByKey.get(row.sampleKey);
              if (!art) return null;

              return (
                <div className="art-lab-matrix-row" key={row.sampleKey}>
                  <div className="art-lab-matrix-sample">
                    <span className="art-lab-matrix-sample-name">
                      {row.label}
                    </span>
                    <span className="art-lab-matrix-sample-note">
                      {row.note}
                    </span>
                  </div>
                  {PHASE_COLUMNS.map((phase) => (
                    <div
                      className="art-lab-frame-cell"
                      data-phase-cell={phase.id}
                      data-sample-cell={row.sampleKey}
                      key={phase.id}
                    >
                      <div
                        className="art-lab-frame-stage"
                        data-phase={phase.id}
                      >
                        <PaintingFrame art={art}>
                          <ArtImage art={art} />
                        </PaintingFrame>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {items.map((sample) => (
        <section className="art-lab-sample" key={sample.key}>
          <div className="art-lab-caption">
            <h2 className="art-lab-sample-title">{sample.art.title}</h2>
            <p className="art-lab-caption-line">{sample.caption}</p>
            {sample.note ? (
              <p className="art-lab-caption-note">{sample.note}</p>
            ) : null}
          </div>

          <div className="art-lab-stages">
            {CARD_SIZES.map((size) => (
              <figure className="art-lab-figure" key={size.label}>
                <figcaption className="art-lab-size">{size.label}</figcaption>
                <div
                  className="art-lab-stage"
                  style={{ width: size.width, height: size.height }}
                >
                  <ArtCard art={sample.art} />
                </div>
              </figure>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
