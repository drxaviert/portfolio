import type { ReactNode } from "react";
import type { PlayMeta } from "@/lib/play";
import { BlurStack } from "@/components/work/blur-stack";
import { ScrollRevealBox } from "@/components/motion/scroll-reveal-box";
import { OverlayScrollbar } from "@/components/ui/overlay-scrollbar";
import { Breadcrumb } from "@/components/work/breadcrumb";
import { IntroBand, READER_SCROLL_ID } from "@/components/work/parts";
import { RuleSpotlight } from "@/components/work/rule-spotlight";
import { ENTER_WITH_PANEL } from "@/components/work/enter-with-panel";
import { MediaZoomProvider } from "@/components/work/media-zoom";
import { ReaderRail } from "@/components/work/reader-rail";
import { RingHoverPointer } from "@/components/home/ring-pointer";
import "@/components/home/ring-hover.css";
import "@/components/work/reader.css";
import "@/components/work/entrance.css";
import "@/components/work/drawer-grid.css";

/**
 * A Play study inside the drawer: the work reader's frame (breadcrumb, rail,
 * intro, prose column) without a cover or a next-study link. It enters like one
 * too, all at once with the panel (enter-with-panel.ts).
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

      <ScrollRevealBox
        id={READER_SCROLL_ID}
        className={`wd-reader-scroll ${ENTER_WITH_PANEL}`}
      >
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
      </ScrollRevealBox>
    </>
  );
}
