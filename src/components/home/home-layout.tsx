import type { CSSProperties, ReactNode } from "react";
import { HorizonLive } from "@/components/horizon/horizon-live";
import { EDGE_PULL } from "@/components/motion/edge-pull";
import { ENTRANCE_PRIME_NAME } from "@/lib/entrance-clock-script";
import { SITE_NAME } from "@/lib/site";
import { HiddenBandImages } from "./band-image-loading";
import { EntranceCell } from "./entrance-cell";
import type { EntranceVariant } from "./entrance-cell";
import { HomeEntrancePlayed } from "./home-entrance";
import { EntranceGrain } from "./entrance-grain";
import { HomeCarousel } from "./carousel/home-carousel";
import type { CarouselItem } from "./carousel/home-carousel";
import { EMPTY_WORK_LABEL } from "./empty-work";
import { FrameLineSpotlight } from "./frame-line-spotlight";
import { HomePull } from "./home-pull";
import { PlayCard, ProjectCard, WorkSlivers } from "./home-cards";
import { NowPlayingCard } from "./now-playing-card";
import { RingHoverPointer } from "./ring-pointer";
import "./ring-hover.css";
import "./home-cover.css";

/*
 * The frame hairlines keep main's full-length treatment: the verticals run
 * the full viewport height and the horizontals span the frame width, so they
 * cross at the frame corners. Their positions follow the active composition:
 * the xl box is the 910px ink frame (780px content + 64px bottom gap + 65px
 * top gap including the 1px line, plus 1px slack) and the tablet box is the
 * 768x964 artboard. `--frame-line-top` / `--frame-line-height` place the
 * horizontals; `--frame-line-v-top` / `--frame-line-v-height` extend the
 * verticals to the viewport in globals.css.
 */

/**
 * The home page layout, shared by / and /work.
 *
 * Mirrors the final Figma frames (Day 121:2003, Night 121:3243): a 1200-wide
 * frame with 1px hairlines, the now-playing card plus the Play card shell, the
 * 753/180/83/84 main band and the nav bar. The page picks one of three composed
 * frames by width, all from one table (src/lib/home-frames.ts): the 768 tablet
 * frame (768-1023), the 1120 laptop frame (1024-1279) and this 1440 desktop
 * one (1280 up). Each sets its own card size, band height and slot widths.
 *
 * Hover is the promoted "Ring + nav bar" language: every card and the nav bar
 * is one ring surface that grows into its own box and is lit by a glow in the
 * phase's horizon palette (see ring-hover.css).
 *
 * `entrance` wraps each card in an animation cell (the nav, which lives in the
 * root layout's dock, is reached from home-entrance.css) and puts
 * data-entrance on <main> for the variant CSS. `/` passes `entrance="soft"
 * shipped`, which adds the veil layer and the one-play-per-document gate.
 *
 * `shipped` marks <main> so the entrance CSS can scope the production
 * entrance.
 */
export type HomeWorkSource = {
  title: string;
  onOpen: (element: HTMLElement) => void;
  slivers?: { title: string; onOpen: (element: HTMLElement) => void }[];
};

type HomeLayoutProps = {
  /**
   * Optional interactive hook: makes the work cards clickable and labels the
   * slivers. Omitted on /, where every card keeps its shipped, non-interactive
   * behaviour.
   */
  work?: HomeWorkSource;
  /**
   * The homepage's featured study. The card becomes the link into the
   * intercepted reader; the title is read on the server so the client graph
   * never touches the content loader.
   */
  featured?: {
    slug: string;
    title: string;
  };
  /**
   * The endless carousel items, front first. From md up they replace the
   * middle row; below md it is the same carousel run vertically.
   */
  items?: CarouselItem[];
  entrance?: EntranceVariant;
  shipped?: boolean;
  /**
   * Optional server-rendered Play card. The layout does not fetch on its own:
   * a server route that owns the data passes the filled card here, and without
   * one the empty shell renders.
   */
  playCard?: ReactNode;
  /**
   * Draw the horizon inside this layout. The shipped routes pass false: the
   * site layout's SharedHorizon owns the one canvas above both routes.
   */
  horizon?: boolean;
};

export function HomeLayout({
  work,
  featured,
  items,
  entrance,
  shipped = false,
  playCard,
  horizon = true,
}: HomeLayoutProps = {}) {
  const hasCarousel = !work && items !== undefined && items.length > 0;

  return (
    <main
      data-home-root=""
      data-entrance={entrance}
      data-entrance-shipped={shipped ? "" : undefined}
      className={`relative flex min-h-dvh flex-col overflow-hidden text-on-surface ${
        horizon ? "bg-surface" : "bg-transparent"
      }`}
    >
      {/* The page's one heading (pf-h2p.32.5): the cards carry their own
          titles, so it is for screen readers and the document outline only. */}
      <h1 className="sr-only">{`${SITE_NAME}, selected work`}</h1>
      {horizon ? <HorizonLive /> : null}
      {/* Prototype hook: the grain sits above the glow and under the cards,
          so it can only live between the two. Absent on `/`. */}
      {entrance === "grain" ? <EntranceGrain /> : null}
      <RingHoverPointer />

      <div
        data-home-frame=""
        className="relative mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-4 py-4"
        style={{ "--home-pull-max": `${EDGE_PULL.maxPx}px` } as CSSProperties}
      >
        {/* The four frame hairlines keep main's full-length treatment: the
            verticals run the whole viewport height and the horizontals span
            the frame width, crossing at the frame corners. Only their
            positions follow the composition: the tablet box is 768x964 and
            the xl box is the 910px ink frame centred in the viewport. */}
        <span
          aria-hidden="true"
          data-frame-line="v"
          className="pointer-events-none absolute left-0 hidden w-px bg-frame-line md:block"
          style={{
            top: "var(--frame-line-v-top)",
            height: "var(--frame-line-v-height)",
          }}
        />
        <span
          aria-hidden="true"
          data-frame-line="v"
          className="pointer-events-none absolute right-0 hidden w-px bg-frame-line md:block"
          style={{
            top: "var(--frame-line-v-top)",
            height: "var(--frame-line-v-height)",
          }}
        />
        <span
          aria-hidden="true"
          data-frame-line="h"
          className="pointer-events-none absolute inset-x-0 hidden h-px bg-frame-line md:block"
          style={{ top: "var(--frame-line-top)" }}
        />
        <span
          aria-hidden="true"
          data-frame-line="h"
          className="pointer-events-none absolute inset-x-0 hidden h-px bg-frame-line md:block"
          style={{
            top: "calc(var(--frame-line-top) + var(--frame-line-height) - 1px)",
          }}
        />

        {/* Centred, so it holds its whole height (home-frames.ts) from its
            first tag: painted before the rest of the HTML arrived, it stood
            too low and then jumped. */}
        <div
          className={`relative mx-auto my-auto flex w-full max-w-[1136px] flex-col gap-3 ${
            hasCarousel ? "min-h-(--home-column-h)" : ""
          }`}
        >
          {/* Top band, md and up only: the phone shows the work stack alone. The
              xl frame pairs the now-playing card with the Play
              card (275 + 12 + 849 at 1440); the 768 frame pairs the same card
              at 220 with it (220 + 12 + 472). Both are 220/276 tall, so the
              visible card drives the row. */}
          <HiddenBandImages>
            <div className="hidden gap-3 md:flex">
              <EntranceCell
                variant={entrance}
                item={1}
                row={1}
                className="shrink-0"
              >
                <NowPlayingCard />
              </EntranceCell>
              <EntranceCell
                variant={entrance}
                item={2}
                row={1}
                className="min-w-0 flex-1"
              >
                {playCard ?? <PlayCard />}
              </EntranceCell>
            </div>
          </HiddenBandImages>

          {items && items.length === 0 ? (
            // No studies yet: one line in the band's own height, in the same
            // place the cards would be. No stand-in card, no empty slot.
            <div className="flex h-[420px] items-center justify-center md:h-(--home-band-h)">
              <p className="text-base text-on-surface-variant">
                {EMPTY_WORK_LABEL}
              </p>
            </div>
          ) : hasCarousel ? (
            <>
              {/* One engine, two orientations (carousel-math.ts AXIS): the
                  four-slot row from md up and the three-slot vertical stack
                  below it. Both are in the HTML so the first paint is right at
                  any width; css shows one, and the one that is hidden is not
                  laid out, measured or animated. */}
              <HomeCarousel
                items={items}
                entrance={entrance}
                orientation="horizontal"
              />
              <HomeCarousel
                items={items}
                entrance={entrance}
                orientation="vertical"
              />
            </>
          ) : (
            <div className="grid gap-3 md:h-(--home-band-h) md:grid-cols-(--home-cols)">
              <EntranceCell variant={entrance} item={3} row={2}>
                {work ? (
                  <ProjectCard title={work.title} onOpen={work.onOpen} />
                ) : (
                  <ProjectCard title={featured?.title} slug={featured?.slug} />
                )}
              </EntranceCell>
              <WorkSlivers items={work?.slivers} entrance={entrance} />
            </div>
          )}

          {/* The nav itself lives in the root layout, so one element carries
              from the homepage into the drawer. This slot reserves its box and
              gives the dock its home position. The slot keeps item 7 so the
              reading order stays whole; the nav's own entrance is applied to
              the dock in home-entrance.css. */}
          <EntranceCell variant={entrance} item={7} row={3}>
            <div className="h-16" aria-hidden="true" data-nav-slot="" />
          </EntranceCell>
        </div>

        <FrameLineSpotlight />
      </div>

      {/* The shipped entrance's veil: server-rendered so the first frame is
          already washed, CSS-only so it clears without JS, and cancelled by
          the played gate on a client-side return. */}
      {shipped && entrance === "soft" ? (
        <>
          <div aria-hidden="true" className="entrance-soft" />
          {/* Drawn once, unseen, before the run (home-entrance.css). The text is
              what the browser reports as shown; React's types do not know the
              attribute. */}
          <div aria-hidden="true" className="entrance-prime">
            <span {...{ elementtiming: ENTRANCE_PRIME_NAME }}>·</span>
            {[0.25, 0.5, 1, 2, 3, 4].map((radius) => (
              <span
                key={radius}
                style={{ "--radius": `${radius}px` } as CSSProperties}
              />
            ))}
          </div>
        </>
      ) : null}
      {shipped ? <HomeEntrancePlayed /> : null}
      {/* Waits for the entrance to have played, so it ships with it. */}
      {shipped ? <HomePull /> : null}
    </main>
  );
}
