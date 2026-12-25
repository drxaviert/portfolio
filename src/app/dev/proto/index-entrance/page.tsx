import { notFound } from "next/navigation";
import { IndexEntranceCompare } from "./compare";

/**
 * Throwaway prototype (pf-3x9.161): two entrances for the /work and /play index
 * pages, side by side. Each frame is the real site at 1440x900; the variants
 * live in src/components/dev/index-entrance.ts. Dev-only; a production build
 * 404s.
 */
export const metadata = {
  title: "Prototype · index entrance",
  robots: { index: false, follow: false },
};

export default function IndexEntrancePage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <IndexEntranceCompare />;
}
