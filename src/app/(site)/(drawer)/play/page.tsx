import type { Metadata } from "next";
import { SectionPanel } from "@/components/work/section-panel";

export const metadata: Metadata = {
  title: "Play",
  description: "Interactive art, experiments and small toys.",
};

export default function PlayPage() {
  return (
    <SectionPanel section="Play" title="Experiments are on the way.">
      <p>
        Interactive art, motion studies and small toys will live here. Nothing
        is ready to share yet.
      </p>
    </SectionPanel>
  );
}
