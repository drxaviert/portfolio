import Link from "next/link";
import { MediaThumb } from "@/components/media/media-thumb";
import { DRAWER_NAV } from "@/lib/drawer-routes";
import type { Still } from "@/lib/thumb-phase";
import "./work-list.css";

export type IndexRowProps = {
  href: string;
  title: string;
  /** Free text ("2025", "Current"). A row without one leaves no gap for it. */
  year?: string;
  role: string;
  summary?: string;
  /** The phone's still; a row without one gives its text the whole width. */
  thumb?: Still | "orb" | null;
};

/**
 * One row of an index page: the only markup for a /work or /play entry, so both
 * lists read the same at every width (work-list.css). From 768 it is the year,
 * the copy and the role on the drawer grid; on a phone the year is a meta line
 * above the title, a small still sits beside the two of them, and the summary
 * takes the full width below.
 *
 * The list item around it stays with the page: it carries the entrance, the
 * divider and, on /work, the filter motion.
 */
export function IndexRow({
  href,
  title,
  year,
  role,
  summary,
  thumb,
}: IndexRowProps) {
  return (
    <Link
      href={href}
      {...DRAWER_NAV}
      className="wd-work-row"
      data-work-no-year={year ? undefined : ""}
      aria-label={[title, year, role].filter(Boolean).join(", ")}
    >
      {year ? <span className="wd-work-year">{year}</span> : null}
      <span className="wd-work-main">
        <span className="wd-work-title" dir="auto">
          {/* A line never starts with the pipe, as on the home cards. */}
          {title.replaceAll(" |", "\u00a0|")}
        </span>
        {summary ? (
          <span className="wd-work-summary" dir="auto">
            {summary}
          </span>
        ) : null}
      </span>
      {thumb ? <MediaThumb still={thumb} /> : null}
      <span className="wd-work-role" dir="auto">
        {role}
      </span>
    </Link>
  );
}
