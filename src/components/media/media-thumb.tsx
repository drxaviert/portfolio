import { focalStyle } from "@/lib/media-focal";
import type { Still } from "@/lib/thumb-phase";
import "./media-thumb.css";

/**
 * A small decorative still beside a link's text on a phone: the index rows and
 * a study's "Next project". The link already names the piece, so it is hidden
 * from assistive technology; an image that fails leaves the plain surface.
 */
export function MediaThumb({ still }: { still: Still | "orb" }) {
  return (
    <span
      className="media-thumb"
      aria-hidden="true"
      style={still === "orb" ? undefined : focalStyle(still.focal)}
    >
      {still === "orb" ? (
        <span className="media-thumb-orb" />
      ) : (
        // Already a small file: no optimiser request.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={still.url}
          width={still.width}
          height={still.height}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
        />
      )}
    </span>
  );
}
