import type { ReactNode } from "react";
import { BlurStack } from "./blur-stack";
import { Breadcrumb } from "./breadcrumb";
import { INDEX_SCROLL_ID, INDEX_TITLE_ID } from "./work-index-ids";
import "./work-list.css";
import "./work-index.css";

/**
 * A drawer section with a route but no content yet. It is the /work index's
 * shell (blur band, scroller, column, focus-target title, breadcrumb row) with
 * placeholder copy where the list would be, so the section opens, morphs the
 * nav and closes exactly as /work does.
 */
export function SectionPanel({
  section,
  title,
  children,
}: {
  /** The section's name, shown in the breadcrumb and as the page's h1. */
  section: string;
  /** The line the copy opens with. */
  title: string;
  children: ReactNode;
}) {
  return (
    <>
      <BlurStack height="calc(var(--wd-nav-inset) + var(--wd-nav-height))" />

      <div id={INDEX_SCROLL_ID} className="wd-index-scroll">
        <div className="wd-index-column wd-work-column">
          <h1 id={INDEX_TITLE_ID} tabIndex={-1} className="wd-work-sr-only">
            {section}
          </h1>

          <div className="wd-work-controls">
            <Breadcrumb section={section} />
          </div>

          <div className="mt-10 max-w-prose">
            <p className="text-balance text-title-fluid font-semibold">
              {title}
            </p>
            <div className="mt-5 space-y-4 text-base leading-relaxed text-on-surface-variant">
              {children}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
