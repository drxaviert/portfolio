import { notFound } from "next/navigation";
import { OrbScared } from "./orb-scared";

/**
 * Throwaway prototype: a "scared" emotion for the nav orb, four variations.
 * Dev-only; a production build 404s. The live nav is untouched.
 */
export const metadata = {
  title: "Prototype · orb scared",
  robots: { index: false, follow: false },
};

export default function OrbScaredPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <OrbScared />;
}
