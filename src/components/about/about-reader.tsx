import type { ReactNode } from "react";
import { BlurStack } from "@/components/work/blur-stack";
import { OverlayScrollbar } from "@/components/ui/overlay-scrollbar";
import { Breadcrumb } from "@/components/work/breadcrumb";
import { READER_SCROLL_ID, READER_TITLE_ID } from "@/components/work/parts";
import { ReaderMobileActions, ReaderRail } from "@/components/work/reader-rail";
import "@/components/home/ring-hover.css";
import "@/components/work/reader.css";
import "@/components/work/entrance.css";
import "./about-reader.css";

/**
 * /about inside the drawer, in the case study's frame: the same breadcrumb row,
 * rail and prose column as `Reader`, minus the intro band and the next-study
 * link. The copy sits in the right half of the grid. The
 * breadcrumb stops at the section ("Home / About") because About is a page, not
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

      <div id={READER_SCROLL_ID} className="wd-reader-scroll about-reader">
        {/* The case study's back row: the breadcrumb takes the reading column's
            box, so its first letter lands on the title's left edge. */}
        <div className="wd-reader-back-row">
          <Breadcrumb section="About" />
        </div>

        <div className="wd-reader-column">
          <div className="wd-rail">
            <ReaderRail />
          </div>

          <div className="wd-reader-main">
            <div className="wd-prose">
              <div className="about-copy">
                {photo ? <div className="about-photo">{photo}</div> : null}
                <div className="about-text">
                  <h1
                    id={READER_TITLE_ID}
                    tabIndex={-1}
                    dir="auto"
                    className="wd-p about-lead"
                  >
                    {title}
                  </h1>
                  {children}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ReaderMobileActions />
    </>
  );
}
