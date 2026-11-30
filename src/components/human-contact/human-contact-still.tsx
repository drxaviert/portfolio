/**
 * The pre-rendered grid, used underneath the live canvas.
 *
 * It is the first paint and the permanent floor: Safari never mounts the
 * WebGL scene, and a missing or lost context leaves this frame in place. The
 * file is captured from the real render, so the fallback is the same artwork
 * the live scene shows.
 */
export const HUMAN_CONTACT_STILL_SRC =
  "/human-contact/human-contact-still.webp";

/**
 * A 16px blur of the still, painted as the img's own background so the frame
 * shows the artwork's tones before the file arrives on a slow link. Regenerate
 * if the still changes (sharp: resize 16px wide, WebP quality 50).
 */
const HUMAN_CONTACT_STILL_LQIP =
  "data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoQAAkAAsBMJaQAA3AA/vXgwAA=";

/**
 * `priority` is for the full-screen route, where the still is the first paint;
 * the work drawer's embed sits below the fold and loads lazily.
 */
export function HumanContactStill({ priority = false }: { priority?: boolean }) {
  return (
    // A fixed local asset, already encoded at its display size; next/image
    // would add a resizer hop for one still.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="hc-still"
      src={HUMAN_CONTACT_STILL_SRC}
      alt=""
      width={1920}
      height={1080}
      draggable={false}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      style={{ backgroundImage: `url("${HUMAN_CONTACT_STILL_LQIP}")` }}
    />
  );
}
