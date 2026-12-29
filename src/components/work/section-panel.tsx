import type { CSSProperties, ReactNode } from "react";
import { BlurStack } from "./blur-stack";
import { OverlayScrollbar } from "@/components/ui/overlay-scrollbar";
import { Breadcrumb } from "./breadcrumb";
import { GridRow } from "./grid-row";
import { PageHeader } from "./page-header";
import { SectionEntrance } from "./section-entrance";
import { INDEX_SCROLL_ID } from "./work-index-ids";
import { IndexRail } from "./reader-rail";
import "./reader.css";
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
  controls,
  wide = false,
  label,
  aside,
  children,
}: {
  /** The section's name, shown in the breadcrumb. */
  section: string;
  /**
   * The line the copy opens with, the page's h1. Omit it for a section that
   * leads straight with its list, as /work does: the h1 is then the section's
   * name (drawn on a phone, read out only from 768), and `children` is the
   * shared list (index-list.tsx), whose items carry their own entrance.
   */
  title?: string;
  /** At the end of the breadcrumb's line: the List / Grid switch. */
  controls?: ReactNode;
  /** Lets the body use the full column instead of the reading measure. */
  wide?: boolean;
  /** Small muted label in the left meta cell of the opening row. */
  label?: ReactNode;
  /** Optional right-aligned meta in the opening row's right cell. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <BlurStack height="calc(var(--wd-nav-inset) + var(--wd-nav-height))" />
      <OverlayScrollbar targetId={INDEX_SCROLL_ID} />

      <div id={INDEX_SCROLL_ID} className="wd-index-scroll">
        <SectionEntrance className="wd-index-column wd-work-column">
          <div className="wd-work-controls">
            <Breadcrumb section={section} titled />
            {controls}
          </div>

          {title === undefined ? (
            <PageHeader
              className="wd-index-header"
              title={section}
              hiddenFromMd
            />
          ) : null}

          <IndexRail />

          {title === undefined ? (
            children
          ) : (
            <div
              className="wd-section-copy"
              data-work-enter=""
              style={{ "--work-enter-i": 1 } as CSSProperties}
            >
              <GridRow label={label} aside={aside}>
                <PageHeader title={title} />
                {wide ? null : (
                  <div className="mt-5 max-w-prose space-y-4 text-body text-on-surface-variant">
                    {children}
                  </div>
                )}
              </GridRow>
              {wide ? (
                <div className="space-y-4 text-body text-on-surface-variant">
                  {children}
                </div>
              ) : null}
            </div>
          )}
        </SectionEntrance>
      </div>
    </>
  );
}
