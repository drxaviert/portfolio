import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DesignSystemDoc } from "@/components/design-system/design-system-doc";
import { SectionPanel } from "@/components/work/section-panel";

export const metadata: Metadata = {
  title: "Design system",
  description: "The tokens, type and motion behind this site.",
};

export default function DesignSystemPage() {
  // The content is unfinished: hidden from the published site, still open in dev.
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <SectionPanel section="Design system" title="How this site is built." wide>
      <DesignSystemDoc />
    </SectionPanel>
  );
}
