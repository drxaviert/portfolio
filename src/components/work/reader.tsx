import type { ReactNode } from "react";
import { nextWork, prevWork } from "@/lib/work";
import type { WorkMeta } from "@/lib/work";
import { Breadcrumb } from "./breadcrumb";
import { IntroBand, ProjectNav, READER_SCROLL_ID } from "./parts";
import { ReaderMobileActions, ReaderRail } from "./reader-rail";
import { BlurStack } from "./blur-stack";
import { RuleSpotlight } from "./rule-spotlight";
import { OverlayScrollbar } from "@/components/ui/overlay-scrollbar";
import { MediaZoomProvider } from "./media-zoom";
import "@/components/home/ring-hover.css";
import "./reader.css";
import "./entrance.css";
import "./drawer-grid.css";

import { ENTER_WITH_PANEL } from "./enter-with-panel";
import { ReaderStagger } from "./reader-stagger";

export { READER_SCROLL_ID } from "./parts";

export type ReaderProps = {
  meta: WorkMeta;
  children: ReactNode;
};

/**
 * The drawer's study content: one scroll container, so the margin notes, the
 * wide breakouts and the sticky rail all measure against the same box.
 *
 * The panel itself — its inset, radius, shadow, dialog role and morph — belongs
 * to the drawer (`drawer-shell.tsx`), which is the same panel the index uses.
 * A study only fills it.
 */
export function Reader({ meta, children }: ReaderProps) {
  return (
    <>
      <BlurStack height="calc(var(--wd-nav-inset) + var(--wd-nav-height))" />
      <OverlayScrollbar targetId={READER_SCROLL_ID} />
      <RuleSpotlight />
      <ReaderStagger slug={meta.slug} />

      <div
        id={READER_SCROLL_ID}
        className={`wd-reader-scroll ${ENTER_WITH_PANEL}`}
      >
        <div className="wd-reader-back-row">
          <Breadcrumb title={meta.title} titled />
        </div>

        <div className="wd-reader-column">
          {/* The rail is anchored to the whole column, not to the article:
              "↑ Top" pins to the scroll area's foot from the
              first paint, and the rail still spans the full article. The way
              back to the index is the shared Breadcrumb above, not the rail. */}
          <div className="wd-rail">
            <ReaderRail />
          </div>

          <div className="wd-reader-main">
            <IntroBand meta={meta} />

            <div className="wd-prose wd-prose-case">
              <MediaZoomProvider>{children}</MediaZoomProvider>
            </div>

            <ProjectNav prev={prevWork(meta.slug)} next={nextWork(meta.slug)} />
          </div>
        </div>
      </div>

      {/* Below 1024px the reach-to-top button is fixed to the panel's foot,
          outside the scroll container so it stays put while the article moves.
          The way back is the shared Breadcrumb at the top, on every width. */}
      <ReaderMobileActions />
    </>
  );
}
