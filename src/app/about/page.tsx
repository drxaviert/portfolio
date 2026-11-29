import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/system/placeholder-page";

export const metadata: Metadata = {
  title: "About",
  description: "Who I am and how I work.",
};

export default function AboutPage() {
  return (
    <PlaceholderPage kicker="About" title="A proper introduction is coming.">
      <p>
        This page will cover who I am, how I work and what I care about. For
        now, the work says most of it.
      </p>
    </PlaceholderPage>
  );
}
