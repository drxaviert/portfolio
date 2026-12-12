import type { CSSProperties } from "react";
import Link from "next/link";
import { DRAWER_NAV } from "@/lib/drawer-routes";
import type { Metadata } from "next";
import { SectionPanel } from "@/components/work/section-panel";
import { listPlay } from "@/lib/play";
import "@/components/work/work-list.css";

export const metadata: Metadata = {
  title: "Play",
  description: "Interactive art, experiments and small toys.",
};

export default function PlayPage() {
  return (
    <SectionPanel section="Play">
      <ul className="wd-work-list" aria-label="Play studies">
        {listPlay().map((entry, index) => (
          <li
            key={entry.slug}
            className="wd-work-row-item"
            data-work-enter=""
            style={{ "--work-enter-i": index } as CSSProperties}
          >
            <Link
              href={`/play/${entry.slug}`}
              {...DRAWER_NAV}
              className="wd-work-row"
              aria-label={`${entry.title}, ${entry.year}, ${entry.role}`}
            >
              <span className="wd-work-year">{entry.year}</span>
              <span className="wd-work-main">
                <span className="wd-work-title">{entry.title}</span>
                <span className="wd-work-summary">{entry.summary}</span>
              </span>
              <span className="wd-work-role">{entry.role}</span>
            </Link>
          </li>
        ))}
      </ul>
    </SectionPanel>
  );
}
