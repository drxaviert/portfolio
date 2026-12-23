import type { CSSProperties } from "react";
import type { Metadata, ResolvingMetadata } from "next";
import { SectionPanel } from "@/components/work/section-panel";
import { IndexRow } from "@/components/work/index-row";
import { listPlay } from "@/lib/play";
import { pageMetadata } from "@/lib/page-metadata";

export function generateMetadata(
  _props: unknown,
  parent: ResolvingMetadata,
): Promise<Metadata> {
  return pageMetadata("/play", parent, {
    title: "Play",
    description: "Interactive art, experiments and small toys.",
  });
}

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
            <IndexRow
              href={`/play/${entry.slug}`}
              title={entry.title}
              year={entry.year}
              role={entry.role}
              summary={entry.summary}
              thumb={entry.thumb}
            />
          </li>
        ))}
      </ul>
    </SectionPanel>
  );
}
