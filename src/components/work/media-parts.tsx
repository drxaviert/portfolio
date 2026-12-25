import { Children, isValidElement, type ReactNode } from "react";
import { Media } from "@/components/media/media";
import { getMedia } from "@/lib/media";
import { MasonryColumns } from "./masonry-columns";
import { parseAspect } from "./masonry";
import { MediaZoom } from "./media-zoom";
import { StepFigurePanel } from "./step-figure";

/**
 * The Margin layout's media slots. These stay server components so an id can be
 * resolved to its manifest before render; the stateful figures live in
 * `parts.tsx` and `step-figure.tsx`.
 *
 * Each slot accepts a `media` id, a `<Media>` child, or neither. With neither
 * it draws the neutral `div.wd-media` box the site shipped with, which is why
 * every existing page renders exactly as it did.
 */

/**
 * One manifest in a slot; an image or a video opens in a lightbox on click.
 * `parallax` is a figure's: a step figure and a contact sheet are read edge to
 * edge, so they stay whole.
 */
function MediaSlot({
  id,
  className,
  sizes,
  parallax = false,
}: {
  id: string;
  className: string;
  sizes?: string;
  parallax?: boolean;
}) {
  const media = getMedia(id);
  const frame = (
    <Media
      id={id}
      className={className}
      sizes={sizes}
      controls={media.kind === "video" && media.controls === true}
      parallax={parallax}
    />
  );

  return (
    <MediaZoom media={media} alt={media.alt}>
      {frame}
    </MediaZoom>
  );
}

export function Figure({
  caption,
  aspect = "16 / 9",
  marginCaption = false,
  wide = false,
  className = "",
  media,
  children,
}: {
  caption?: string;
  aspect?: string;
  marginCaption?: boolean;
  wide?: boolean;
  className?: string;
  /** A media id from `content/media/`; ignored when `children` is given. */
  media?: string;
  children?: ReactNode;
}) {
  const classes = ["wd-fig", wide && "wd-fig-wide", className]
    .filter(Boolean)
    .join(" ");

  const slot =
    children ??
    (media ? (
      <MediaSlot
        id={media}
        className="wd-media"
        parallax
        sizes={
          wide
            ? "(min-width: 768px) 79vw, 100vw"
            : "(min-width: 768px) 560px, 100vw"
        }
      />
    ) : null);

  return (
    <figure className={classes}>
      {slot ?? <div className="wd-media" style={{ aspectRatio: aspect }} />}
      {caption ? (
        <figcaption
          dir="auto"
          className={["wd-caption", marginCaption && "wd-caption-margin"]
            .filter(Boolean)
            .join(" ")}
        >
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

/**
 * A row of 2 or 3 figures, matching a live page's two- or three-up grid.
 * The row takes the same full 12-column span as a wide figure on desktop
 * and stacks to one column below 768px.
 */
export function Row({
  cols = 2,
  masonry = false,
  children,
}: {
  cols?: 2 | 3;
  /** Packs figures into flex columns (3, then 2, then 1) at their own aspect;
   *  the count follows the viewport, not `cols`. */
  masonry?: boolean;
  children: ReactNode;
}) {
  if (!masonry) {
    return (
      <div className="wd-fig-row" data-cols={cols}>
        {children}
      </div>
    );
  }

  const items = Children.toArray(children)
    .filter(isValidElement)
    .map((node) => ({ node, ratio: figureRatio(node.props) }));

  return (
    <div className="wd-fig-row" data-cols={cols} data-masonry="">
      <MasonryColumns items={items} />
    </div>
  );
}

/** A figure's width / height: its manifest when it has one, else its aspect. */
function figureRatio(props: unknown): number {
  const { media, aspect } = props as { media?: string; aspect?: string };
  if (media) {
    const { width, height } = getMedia(media);
    return width / height;
  }
  return (aspect && parseAspect(aspect)) || 16 / 9;
}

export function StepFigure({
  steps,
  media,
  children,
}: {
  steps: string[];
  media?: string;
  children?: ReactNode;
}) {
  const slot =
    children ??
    (media ? <MediaSlot id={media} className="wd-step-media" /> : undefined);

  return <StepFigurePanel steps={steps} media={slot} />;
}

export function ContactSheet({
  caption,
  media,
  children,
}: {
  caption: string;
  media?: string;
  children?: ReactNode;
}) {
  const slot =
    children ??
    (media ? <MediaSlot id={media} className="wd-contact-media" /> : null);

  return (
    <figure className="wd-contact">
      {slot ? (
        <div className="wd-contact-single">{slot}</div>
      ) : (
        <div className="wd-contact-grid" aria-hidden="true">
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="wd-media" />
          ))}
        </div>
      )}
      <figcaption className="wd-caption" dir="auto">
        {caption}
      </figcaption>
    </figure>
  );
}
