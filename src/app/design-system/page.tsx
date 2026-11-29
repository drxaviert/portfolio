import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/system/placeholder-page";

export const metadata: Metadata = {
  title: "Design system",
  description: "The tokens, type and motion behind this site.",
};

export default function DesignSystemPage() {
  return (
    <PlaceholderPage kicker="Design system" title="The system is being written up.">
      <p>
        The colour phases, type scale, surfaces and motion behind this site
        will be documented here.
      </p>
    </PlaceholderPage>
  );
}
