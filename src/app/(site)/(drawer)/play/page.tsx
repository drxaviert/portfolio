import type { Metadata, ResolvingMetadata } from "next";
import { SectionPanel } from "@/components/work/section-panel";
import { IndexList } from "@/components/work/index-list";
import { ViewSwitch } from "@/components/work/view-switch";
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
    <SectionPanel section="Play" controls={<ViewSwitch />}>
      <IndexList
        label="Play studies"
        entries={listPlay().map(
          ({ slug, title, year, role, summary, thumb }) => ({
            slug,
            href: `/play/${slug}`,
            title,
            year,
            role,
            summary,
            thumb,
          }),
        )}
      />
    </SectionPanel>
  );
}
