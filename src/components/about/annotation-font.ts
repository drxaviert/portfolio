import { Permanent_Marker } from "next/font/google";

/**
 * The marker lettering for the family-photo annotations. Imported only by
 * family-photo-annotations.tsx, so the font loads with that component and
 * nowhere else. Permanent Marker reads as a real felt-tip next to the strokes;
 * Caveat Brush was lighter and looked like a signature.
 */
export const markerFont = Permanent_Marker({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});
