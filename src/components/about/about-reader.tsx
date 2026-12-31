import type { ReactNode } from "react";
import { BlurStack } from "@/components/work/blur-stack";
import { RuleSpotlight } from "@/components/work/rule-spotlight";
import { ScrollRevealBox } from "@/components/motion/scroll-reveal-box";
import { OverlayScrollbar } from "@/components/ui/overlay-scrollbar";
import { LeadAlign } from "./lead-align";
import { LinkSwell } from "./link-swell/link-swell";
import { Breadcrumb } from "@/components/work/breadcrumb";
import { PageHeader } from "@/components/work/page-header";
import { SectionEntrance } from "@/components/work/section-entrance";
import { DRAWER_TITLE_ID } from "@/components/work/drawer-title";
import { ENTER_WITH_PANEL } from "@/components/work/enter-with-panel";
import { READER_SCROLL_ID } from "@/components/work/parts";
import { ReaderRail } from "@/components/work/reader-rail";
import "@/components/home/ring-hover.css";
import "@/components/work/reader.css";
import "@/components/work/entrance.css";
import "@/components/work/work-list.css";
import "@/components/work/drawer-grid.css";
import "./about-reader.css";

/**
 * /about inside the drawer, in the case study's frame: the same breadcrumb row,
 * rail and prose column as `Reader`, minus the intro band and the next-study
 * link. The portrait sits on columns 1-6 of the shared 12-column grid, the title and
 * the copy on 7-12; on a phone it is the shared page header, the portrait, the
 * copy. The breadcrumb stops at the section ("Home / About") because About is a page, not
 * a study.
 */
export function AboutReader({
  title,
  photo,
  children,
}: {
  title: string;
  /** Drawn in the left half of the grid, level with the first line of copy. */
  photo?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <BlurStack height="calc(var(--wd-nav-inset) + var(--wd-nav-height))" />
      <OverlayScrollbar targetId={READER_SCROLL_ID} />
      <RuleSpotlight />
      <LeadAlign targetId={DRAWER_TITLE_ID} />

      <ScrollRevealBox
        id={READER_SCROLL_ID}
        className={`wd-reader-scroll about-reader ${ENTER_WITH_PANEL}`}
      >
        <SectionEntrance className="about-entrance">
          {/* The case study's back row: the breadcrumb takes the reading column's
            box, so its first letter lands on the title's left edge. */}
          <div className="wd-reader-back-row">
            <Breadcrumb section="About" titled />
          </div>

          <div className="wd-reader-column">
            <div className="wd-rail">
              <ReaderRail />
            </div>

            <div className="wd-reader-main">
              <div className="wd-prose about-prose">
                <div className="about-copy wd-grid">
                  <PageHeader
                    className="about-header"
                    title={title}
                    titleClassName="about-lead"
                  />
                  {photo ? (
                    <div className="about-photo wd-col-1-6">{photo}</div>
                  ) : null}
                  <LinkSwell
                    links=".wd-link"
                    className="about-text wd-col-7-12"
                  >
                    {children}
                  </LinkSwell>
                </div>
              </div>
            </div>
          </div>
        </SectionEntrance>
      </ScrollRevealBox>
    </>
  );
}
