import type { ReactNode } from "react";
import { BlurStack } from "@/components/work/blur-stack";
import { OverlayScrollbar } from "@/components/ui/overlay-scrollbar";
import { Breadcrumb } from "@/components/work/breadcrumb";
import { IntroBand, READER_SCROLL_ID } from "@/components/work/parts";
import { ReaderMobileActions, ReaderRail } from "@/components/work/reader-rail";
import type { WorkMeta } from "@/lib/work";
import "@/components/home/ring-hover.css";
import "@/components/work/reader.css";
import "@/components/work/entrance.css";
import "./about-reader.css";

/**
 * /about inside the drawer, in the case study's frame: the same breadcrumb row,
 * rail, intro band and prose column as `Reader`, minus the next-study link. The
 * breadcrumb stops at the section ("Home / About") because About is a page, not
 * a study.
 */
export function AboutReader({
  meta,
  children,
}: {
  meta: Pick<WorkMeta, "title" | "subtitle" | "role" | "year">;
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
            <IntroBand
              meta={meta}
              labels={{ role: "Role", subtitle: "Type" }}
            />

            <div className="wd-prose">{children}</div>
          </div>
        </div>
      </div>

      <ReaderMobileActions />
    </>
  );
}
