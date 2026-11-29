import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/system/placeholder-page";

export const metadata: Metadata = {
  title: "Play",
  description: "Interactive art, experiments and small toys.",
};

export default function PlayPage() {
  return (
    <PlaceholderPage kicker="Play" title="Experiments are on the way.">
      <p>
        Interactive art, motion studies and small toys will live here. Nothing
        is ready to share yet.
      </p>
    </PlaceholderPage>
  );
}
