import type { Metadata } from "next";
import { DesignSystemDoc } from "@/components/design-system/design-system-doc";
import { SectionPanel } from "@/components/work/section-panel";

export const metadata: Metadata = {
  title: "Design system",
  description: "The tokens, type and motion behind this site.",
};

export default function DesignSystemPage() {
  return (
    <SectionPanel section="Design system" title="How this site is built." wide>
      <DesignSystemDoc />
    </SectionPanel>
  );
}
