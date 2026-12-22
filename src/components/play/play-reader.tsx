import type { ReactNode } from "react";
import type { PlayMeta } from "@/lib/play";
import { BlurStack } from "@/components/work/blur-stack";
import { OverlayScrollbar } from "@/components/ui/overlay-scrollbar";
import { Breadcrumb } from "@/components/work/breadcrumb";
import { IntroBand, READER_SCROLL_ID } from "@/components/work/parts";
import { RuleSpotlight } from "@/components/work/rule-spotlight";
import { ReaderStagger } from "@/components/work/reader-stagger";
import { MediaZoomProvider } from "@/components/work/media-zoom";
import {
  ReaderMobileActions,
  ReaderRail,
} from "@/components/work/reader-rail";
import { RingHoverPointer } from "@/components/home/ring-pointer";
import "@/components/home/ring-hover.css";
import "@/components/work/reader.css";
import "@/components/work/entrance.css";
import "@/components/work/drawer-grid.css";

/**
 * A Play study inside the drawer: the work reader's frame (breadcrumb, rail,
 * intro, prose column) without a cover or a next-study link.
 */
export function PlayReader({
  meta,
  children,
}: {
  meta: PlayMeta;
  children: ReactNode;
}) {
  return (
    <>
      <RingHoverPointer />
      <BlurStack height="calc(var(--wd-nav-inset) + var(--wd-nav-height))" />
      <OverlayScrollbar targetId={READER_SCROLL_ID} />
      <RuleSpotlight />
      <ReaderStagger slug={meta.slug} />

      <div id={READER_SCROLL_ID} className="wd-reader-scroll">
        <div className="wd-reader-back-row">
          <Breadcrumb section="Play" title={meta.title} titled />
        </div>

        <div className="wd-reader-column">
          <div className="wd-rail">
            <ReaderRail />
          </div>

          <div className="wd-reader-main">
            <IntroBand meta={meta} />

            <div className="wd-prose wd-prose-play">
              <MediaZoomProvider>{children}</MediaZoomProvider>
            </div>
          </div>
        </div>
      </div>

      <ReaderMobileActions />
    </>
  );
}
