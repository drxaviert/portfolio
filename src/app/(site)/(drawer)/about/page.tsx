import type { Metadata } from "next";
import { ABOUT_SKETCH } from "@/components/sketch/about-sketch";
import { P5Sketch } from "@/components/sketch/p5-sketch";
import { SectionPanel } from "@/components/work/section-panel";

export const metadata: Metadata = {
  title: "About",
  description: "Who I am and how I work.",
};

export default function AboutPage() {
  return (
    <SectionPanel wide section="About" title="A proper introduction is coming.">
      <p>
        This page will cover who I am, how I work and what I care about. For
        now, the work says most of it.
      </p>
      <P5Sketch
        source={ABOUT_SKETCH}
        caption="A live p5.js sketch and the code running it. Move the pointer over the dots."
      />
    </SectionPanel>
  );
}
